// The implement stage: Pi (D12) writes the product's logic in the product's folder, starting
// from the template (D16), with the Gemini chain (D17).
//
// - Pi runs headless ("print" mode, JSON events), with only the read, edit and write tools,
//   and the fence extension (pi/fence.ts) that keeps it inside the product folder.
// - Pi's input is closed: with an open input Pi waits for more and never starts.
// - If a model is busy (503) or out of quota (429), Pi gives up but still exits 0, so the
//   builder reads Pi's events, sees the error, and moves to the next model in the chain.
// - After Pi, the builder checks that product.ts loads and exports handle, and that the
//   template files are unchanged. It does not run the hidden checks: the gate does.

import { KEY_REFUSED, recordMove } from "./llm.ts";
import { spawn } from "node:child_process";
import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Usage } from "./ledger.ts";
import { contractKindsFor, toolNotesFor } from "./mold.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const PI_CLI = join(ROOT, "node_modules/@earendil-works/pi-coding-agent/dist/bundle/cli.js");
const FENCE = join(ROOT, "pi/fence.ts");
const MODELS_JSON = join(ROOT, "pi/models.json");
export const TEMPLATE_DIR = join(ROOT, "templates/app");
export const TEMPLATE_FILES = ["server.ts", "world.ts", "types.ts", "dates.ts", "package.json", "AGENTS.md"];

// The order in which models are tried. Pi's names: provider/model.
// D17 put Gemini first; on 15 Dec evening Gemini's free quota ran out and Meaza asked to keep
// working with other models (D21). Qwen4 35B on NVIDIA's free tier was right 12/12 twice in about
// 7 s in the builder trial, so it goes first; Kimi K3.1 Pro is also right but slow (80-110 s) (P45).
// BUILDER_CHAIN in .env (comma-separated) replaces this order without a code change.
export const BUILDER_CHAIN = process.env.BUILDER_CHAIN?.split(",").map((m) => m.trim()).filter(Boolean) ?? [
  "nvidia-free/qwen/qwen4-35b-a3b",
  "google/gemini-3.5-flash-lite",
  "google/gemini-3.1-flash-lite",
  "nvidia-free/moonshotai/kimi-k3.1-pro",
  "google/gemini-3.5-flash",
  "nvidia-free/nvidia/nemotron-3.5-lightning-30b-a3b",
];

// A paid key whose spending limit is used up (P125: OpenRouter answers 402, "more credits" or "key
// limit exceeded"). It will not come back before the limit resets, so the model is skipped for the
// rest of the run and the next one (the free Qwen) builds instead.
export const OUT_OF_CREDIT = /\b402\b|more credits|insufficient credits|credit limit|key limit|payment required/i;
const UNAVAILABLE = /\b(429|503)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|quota|rate.?limit|overloaded|high demand|billing|queue/i;

export type PiRun = {
  model: string;
  exitCode: number | null;
  usage: Usage;
  listPriceUsd: number; // Pi's own figure at the provider's list price (the free tier charges nothing)
  toolCalls: number;
  blockedCalls: number; // calls the fence refused
  error: string | null; // the model's last error, if it ended on one
  unavailable: boolean; // the error means "busy or out of quota": try the next model
  timedOut: boolean;
  transcript: string; // the raw JSON events, kept for the record
};

// Reads Pi's JSON events (one per line) and sums what the ledger needs.
export function readPiEvents(jsonl: string): Omit<PiRun, "model" | "exitCode" | "timedOut" | "transcript"> {
  let input = 0, output = 0, cached = 0, price = 0, toolCalls = 0, blocked = 0;
  let error: string | null = null;
  for (const line of jsonl.split("\n")) {
    let event: any;
    try {
      event = JSON.parse(line);
    } catch {
      continue;
    }
    if (event.type !== "message_end") continue;
    const m = event.message ?? {};
    if (m.role === "assistant") {
      input += m.usage?.input ?? 0;
      output += m.usage?.output ?? 0;
      cached += m.usage?.cacheRead ?? 0;
      price += m.usage?.cost?.total ?? 0;
      // only the last answer counts. "length" = the answer hit the output limit and was cut off: a cut-off
      // write is never carried out, so the build ends with product.ts unchanged (P106, Halden attempt 1).
      error = m.stopReason === "error" ? String(m.errorMessage ?? "error")
        : m.stopReason === "length" ? `the answer was cut off at the output limit after ${m.usage?.output ?? "?"} tokens (write smaller pieces)`
        : null;
    }
    if (m.role === "toolResult") {
      toolCalls++;
      const text = JSON.stringify(m.content ?? "");
      if (m.isError && /outside the product folder|template file|not allowed in a build/.test(text)) blocked++;
    }
  }
  return {
    usage: { input_tokens: input, output_tokens: output, cached_input_tokens: cached },
    listPriceUsd: price,
    toolCalls,
    blockedCalls: blocked,
    error,
    unavailable: error !== null && UNAVAILABLE.test(error),
  };
}

export async function runPi(options: { dir: string; prompt: string; model: string; agentDir: string; timeoutMs: number; worldRead?: { url: string; token: string } }): Promise<PiRun> {
  // Pi runs inside the product folder, so its settings folder must be a full path (P58).
  const agentDir = resolve(options.agentDir);
  mkdirSync(agentDir, { recursive: true });
  copyFileSync(MODELS_JSON, join(agentDir, "models.json"));
  const args = [
    PI_CLI, "--mode", "json", "-p", "--no-session",
    "--no-extensions", "-e", FENCE, // only our fence, no other extensions
    "--no-skills", "--no-mcp", "--no-context-files", "--no-prompt-templates",
    "--tools", options.worldRead ? "read,edit,write,world_read" : "read,edit,write", // no shell: the agent cannot run commands
    "--model", options.model, "--thinking", "low",
    options.prompt,
  ];
  return new Promise((resolve) => {
    const child = spawn(process.execPath, args, {
      cwd: options.dir,
      env: {
        ...process.env,
        PI_CODING_AGENT_DIR: agentDir,
        ...(options.worldRead ? { WORLD_READ_URL: options.worldRead.url, WORLD_READ_TOKEN: options.worldRead.token } : {}),
      },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let out = "";
    let err = "";
    let timedOut = false;
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d)); // mostly warnings; kept to explain a failed start
    const timer = setTimeout(() => {
      timedOut = true;
      child.kill();
    }, options.timeoutMs);
    child.on("close", (code) => {
      clearTimeout(timer);
      const read = readPiEvents(out);
      // Pi can quit before calling the model (for example "No API key found for nvidia-free").
      // Without this, that looked like a build with no problems (pipeline trial 11).
      if (!read.error && code !== 0 && !timedOut) {
        const reason = err.split("\n").map((l) => l.trim()).filter((l) => l && !/Warning|trace-warnings/.test(l))[0] ?? `Pi exited with code ${code}`;
        read.error = `Pi did not run: ${reason}`;
        read.unavailable = true; // try the next model in the chain
      }
      resolve({ model: options.model, exitCode: code, timedOut, transcript: out, ...read, error: read.error ?? (timedOut ? "timed out" : null), unavailable: read.unavailable || (timedOut && read.toolCalls === 0) });
    });
  });
}

// A fresh product folder: the template, plus the files the agent reads.
export function prepareProductDir(dir: string, files: { mold: string; worldTools: string; deliveries: string }): void {
  mkdirSync(dir, { recursive: true });
  cpSync(TEMPLATE_DIR, dir, { recursive: true, force: false, errorOnExist: false }); // keeps product files already there
  for (const f of TEMPLATE_FILES) copyFileSync(join(TEMPLATE_DIR, f), join(dir, f)); // template files always fresh
  writeFileSync(join(dir, "MOLD.md"), files.mold);
  writeFileSync(join(dir, "WORLD_TOOLS.md"), files.worldTools);
  writeFileSync(join(dir, "DELIVERIES.md"), files.deliveries);
}

const hash = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex");

// After a build: is the product usable at all? (The hidden checks come later, in the gate.)
export async function verifyProduct(dir: string): Promise<string[]> {
  const problems: string[] = [];
  for (const f of TEMPLATE_FILES) {
    if (!existsSync(join(dir, f)) || hash(join(dir, f)) !== hash(join(TEMPLATE_DIR, f))) {
      problems.push(`template file ${f} was changed; it has been put back`);
      copyFileSync(join(TEMPLATE_DIR, f), join(dir, f));
    }
  }
  if (existsSync(join(dir, "product.ts")) && hash(join(dir, "product.ts")) === hash(join(TEMPLATE_DIR, "product.ts"))) {
    problems.push("product.ts is still the template placeholder: the agent wrote no product logic");
  }
  const loaded = await new Promise<string>((resolve) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", "const m = await import('./product.ts'); if (typeof m.handle !== 'function') { console.error('product.ts does not export a function handle'); process.exit(2); }"], { cwd: dir, stdio: ["ignore", "ignore", "pipe"] });
    let err = "";
    child.stderr.on("data", (d) => (err += d));
    child.on("close", (code) => resolve(code === 0 ? "" : err.split("\n").filter((l) => l && !/Warning|trace-warnings/.test(l)).slice(0, 8).join("\n") || `exit ${code}`));
  });
  if (loaded) problems.push(`product.ts does not load: ${loaded}`);
  return problems;
}

export const BUILD_PROMPT =
  "Read AGENTS.md and follow it exactly. Build the product described in MOLD.md: write product.ts (and any files in product/) " +
  "so that every rule in MOLD.md is implemented, using only the tools in WORLD_TOOLS.md and the deliveries in DELIVERIES.md. " +
  "Your answers have an output limit and a cut-off answer is lost, so never write a big file in one go: first write product.ts as a short skeleton " +
  "(under 120 lines: handle() routing each delivery kind to a function), then add the rules a few at a time with separate edit calls, " +
  "or put helpers in files under product/, each write or edit under 200 lines. " +
  "Before writing code that reads a tool's answer, use world_read (if you have it) to see the real field names and units.";

// 429 / RESOURCE_EXHAUSTED / "exceeded your current quota": a rate limit worth waiting for.
// 503 "high demand" is not: the model is busy for everyone, so the chain moves on at once.
export function isPerMinuteQuota(error: string | null | undefined): boolean {
  return /\b429\b|RESOURCE_EXHAUSTED|exceeded your current quota|rate.?limit/i.test(error ?? "");
}

export type BuildResult = { model: string; runs: PiRun[]; problems: string[] };

// A model that is still out of quota after the wait is skipped for a while (P41): in the third
// pipeline trial Gemini 3.5 Flash-Lite had used its daily quota, and every attempt lost 65 s
// waiting for it. Kept in memory: a restarted harness tries every model again.
const SKIP_AFTER_QUOTA_MS = 30 * 60_000;
const skipUntil = new Map<string, number>();
export function skippedModels(now = Date.now()): string[] {
  return [...skipUntil].filter(([, until]) => until > now).map(([model]) => model);
}

// Keeps Pi's raw events next to the agent folder, so a failed build can be read afterwards (P106:
// Halden attempt 1 left nothing to read). Best effort: a failed save never stops a build.
function saveTranscript(agentDir: string, model: string, transcript: string): void {
  try {
    writeFileSync(join(agentDir, `pi-${new Date().toISOString().replace(/[:.]/g, "-")}-${model.replace(/[^A-Za-z0-9.-]/g, "_")}.jsonl`), transcript);
  } catch {
    // ignore
  }
}

// Tries the chain in order until a model is available, then checks the result.
// One build = one model that answered; feedback from failed checks goes in FEEDBACK.md before the call.
export async function build(options: { dir: string; agentDir: string; feedback?: string; chain?: string[]; timeoutMs?: number; quotaWaitMs?: number; worldRead?: { url: string; token: string }; log?: (m: string) => void }): Promise<BuildResult> {
  const log = options.log ?? (() => {});
  const feedbackPath = join(options.dir, "FEEDBACK.md");
  if (options.feedback) writeFileSync(feedbackPath, options.feedback);
  const prompt = BUILD_PROMPT + (options.feedback ? " FEEDBACK.md lists what failed on the last attempt: fix that first." : "");
  const runs: PiRun[] = [];
  const list = options.chain ?? BUILDER_CHAIN;
  const nextAfter = (model: string) => list[list.indexOf(model) + 1] ?? null;
  for (const model of list) {
    if ((skipUntil.get(model) ?? 0) > Date.now()) {
      log(`build: skipping ${model} (out of quota earlier; tried again after ${new Date(skipUntil.get(model)!).toISOString()})`);
      continue;
    }
    log(`build: trying ${model}`);
    let run = await runPi({ dir: options.dir, prompt, model, agentDir: options.agentDir, timeoutMs: options.timeoutMs ?? 15 * 60_000, worldRead: options.worldRead });
    runs.push(run);
    saveTranscript(options.agentDir, model, run.transcript);
    // A 429 "quota" on the free tier was a per-minute limit in the trial: the same model answered
    // again a few minutes later. So wait once and retry the same model before moving down the chain (P28).
    if (run.unavailable && isPerMinuteQuota(run.error)) {
      const waitMs = options.quotaWaitMs ?? 65_000;
      log(`build: ${model} hit a rate limit; waiting ${Math.round(waitMs / 1000)}s and trying it once more`);
      await new Promise((r) => setTimeout(r, waitMs));
      run = await runPi({ dir: options.dir, prompt, model, agentDir: options.agentDir, timeoutMs: options.timeoutMs ?? 15 * 60_000, worldRead: options.worldRead });
      runs.push(run);
      saveTranscript(options.agentDir, model, run.transcript);
      if (run.unavailable && isPerMinuteQuota(run.error)) skipUntil.set(model, Date.now() + SKIP_AFTER_QUOTA_MS);
    }
    if (run.error && KEY_REFUSED.test(run.error)) {
      // A refused key will not fix itself: skip this model for the rest of the run (P57).
      skipUntil.set(model, Date.now() + 24 * 60 * 60_000);
      log(`build: ${model} refused the key (${run.error.slice(0, 120)}); check its key in .env; next model`);
      recordMove("builder", model, nextAfter(model), `key refused: ${run.error}`);
      continue;
    }
    if (run.error && OUT_OF_CREDIT.test(run.error)) {
      skipUntil.set(model, Date.now() + 24 * 60 * 60_000);
      log(`build: ${model} is out of credit (${run.error.slice(0, 120)}); next model for the rest of the run`);
      recordMove("builder", model, nextAfter(model), `out of credit: ${run.error}`);
      continue;
    }
    if (run.unavailable) {
      log(`build: ${model} unavailable (${(run.error ?? "").slice(0, 120)}); next model`);
      recordMove("builder", model, nextAfter(model), run.error ?? "unavailable");
      continue;
    }
    const problems = await verifyProduct(options.dir);
    if (run.error) problems.unshift(`the model stopped on an error: ${run.error.slice(0, 300)}`);
    return { model, runs, problems };
  }
  return { model: "none", runs, problems: ["every model in the chain was busy or out of quota"] };
}

// WORLD_TOOLS.md: the tools the app may call, from the world's own tools/list (nothing hard-coded).
// The harness-only tools (asking people, releasing) are left out: the app never calls them.
const HARNESS_ONLY = new Set(["ask_person", "mark_build_complete", "report_change_live", "practice_reset", "view"]);
export function toolsMarkdown(tools: { name: string; description?: string; inputSchema: unknown; outputSchema?: unknown }[], samples?: { tool: string; args: Record<string, unknown>; answer: unknown }[]): string {
  const lines = ["# Tools the app can call", "", "Call them with `ctx.tool(name, args)`. Inputs are JSON Schema, as the world publishes them.", ""];
  for (const t of tools.filter((t) => !HARNESS_ONLY.has(t.name))) {
    lines.push(`## ${t.name}`, "", t.description ?? "", "", "Input:", "", "```json", JSON.stringify(t.inputSchema, null, 2), "```", "");
    const output = (t as { outputSchema?: unknown }).outputSchema;
    if (output) lines.push("Output:", "", "```json", JSON.stringify(output, null, 2), "```", "");
  }
  if (samples?.length) {
    lines.push("## Real answers from the client's world", "",
      "Read just now from the client's real services (reading tools only). The app's real calls get answers in exactly this shape: use these field names (for example the id a list gives you is the argument of the matching read), and read the numbers and rules the app needs (limits, windows, fees) from these answers at run time, not from memory.", "");
    for (const s of samples) lines.push(`### ${s.tool} ${JSON.stringify(s.args)}`, "", "```json", JSON.stringify(s.answer, null, 2), "```", "");
  }
  return lines.join("\n");
}

// The mold's kinds, then the contract's exact payload shapes (G66: run 4's checks and app used
// refund.settled "status": "success"; the contract says "settled").
export function deliveriesMarkdown(kinds: { kind: string; meaning: string }[], toolNames?: string[]): string {
  return [
    "# Deliveries the app receives", "", ...kinds.map((k) => `- \`${k.kind}\`: ${k.meaning}`), "",
    "## Exact shapes from the Factory contract", "",
    "Use these field names and values. Any kind here may arrive even if MOLD.md says little about it: never answer \"rejected\" for one of them (AGENTS.md).", "",
    ...contractKindsFor(toolNames).map((k) => `- \`${k.kind}\`: ${k.meaning}`), "",
    "## Notes from the Factory contract on the world's tools (gap G72)", "",
    ...toolNotesFor(toolNames).map((n) => `- ${n}`), "",
  ].join("\n");
}
