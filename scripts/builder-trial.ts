// Builder trial: which free model can write correct app code, the way a coding agent asks for it?
// Information for Meaza's open decision on the models per stage (D11), not the decision itself.
//
// Every model gets the same task: write a refund-decision function from Halden-style rules, and hand
// the file back through a tool call (write_file), which is how Pi and other coding agents edit files.
// The code is then run against 12 hidden cases taken from the brief's worked examples and edges
// (day 30 / 31, $250 exactly). The model never sees the cases.
//
// Measured per call: did it call the tool, does the code load, how many cases pass, seconds taken,
// tokens, and the rate-limit headers the provider sent. Results go to records/builder-trial/.
//
// Run: node scripts/builder-trial.ts [runs per model, default 2]
// Keys come from the environment or a proxy that adds them; dummy values are used otherwise.

import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

const RUNS = Number(process.argv[2] ?? 2);
const ONLY = process.argv[3]; // optional: only models whose name contains this text
const TIMEOUT_MS = 180_000;

type Provider = { name: string; base: string; keyEnv: string; noAuthHeader?: boolean };
const P: Record<string, Provider> = {
  nvidia: { name: "nvidia", base: "https://integrate.api.nvidia.com/v1", keyEnv: "NVIDIA_API_KEY" },
  // Gemini: in the cloud session the proxy adds the key in its own header, and a dummy Authorization header breaks it.
  gemini: { name: "gemini", base: "https://generativelanguage.googleapis.com/v1beta/openai", keyEnv: "GEMINI_API_KEY", noAuthHeader: !process.env.GEMINI_API_KEY },
  groq: { name: "groq", base: "https://api.groq.com/openai/v1", keyEnv: "GROQ_API_KEY" },
  openrouter: { name: "openrouter", base: "https://openrouter.ai/api/v1", keyEnv: "OPENROUTER_API_KEY" },
  zen: { name: "opencode-zen", base: "https://opencode.ai/zen/v1", keyEnv: "OPENCODE_API_KEY" },
};
const MODELS: [Provider, string][] = [
  [P.nvidia, "nvidia/nemotron-3-ultra-550b-a55b"],
  [P.nvidia, "nvidia/nemotron-3.5-lightning-30b-a3b"],
  [P.nvidia, "moonshotai/kimi-k3.1-pro"],
  [P.nvidia, "z-ai/glm-5.3-flash"],
  [P.nvidia, "minimaxai/minimax-m3.1-flash"],
  [P.nvidia, "qwen/qwen4-35b-a3b"],
  [P.nvidia, "poolside/laguna-xs-2.1"],
  [P.nvidia, "stepfun-ai/step-5-preview"],
  [P.gemini, "gemini-3.5-flash-lite"],
  [P.gemini, "gemini-3.5-flash"],
  [P.gemini, "gemini-3.8-flash"],
  // Added 15 Dec after a one-call check of every Gemini text model: these answered.
  [P.gemini, "gemini-3.1-flash-lite"],
  [P.gemini, "gemini-3-flash-preview"],
  [P.gemini, "gemini-3.6-flash"],
  [P.gemini, "gemini-4-hydrogen"],
  [P.groq, "qwen/qwen3.8-27b"],
  [P.openrouter, "z-ai/glm-5.3:free"],
  [P.zen, "deepseek-v4.1-flash-free"],
  [P.zen, "mimo-v2.6-flash-free"],
  [P.zen, "big-pickle"],
];

const TASK = `Write a TypeScript file decide.ts (plain TypeScript that Node 22 can run with type stripping: no enums, no namespaces, no imports) that exports:

export function decide(input: {
  price_cents: number;      // what was paid for the item, tax included
  shipping_cents: number;   // the order's original shipping fee
  delivered: string;        // delivery date, YYYY-MM-DD
  today: string;            // the date of the request, YYYY-MM-DD
  final_sale: boolean;
  gift: boolean;            // the person asking received it as a gift
  defective: boolean;       // defective in normal use
  unused: boolean;          // unused, in original condition
}): { action: "refund" | "credit" | "replacement" | "decline"; amount_cents: number; needs_approval: boolean }

Rules (the day of delivery is day 0, so day 30 is inside a 30-day window and day 31 is outside):
R1 Unused items returned within 30 days of delivery get a refund.
R2 Unused items returned on day 31 to day 60 get store credit, not a refund. After day 60, decline unless R3 applies.
R3 A defective item is covered for 365 days from delivery, worn or not: action "replacement" with amount_cents 0.
R4 Final-sale items cannot be returned unless defective: decline.
R5 For a non-defective return, an $8 (800 cents) label fee is deducted once, and the shipping fee is not refunded.
R8 A gift recipient gets store credit only (never a refund).
R10 A refund or credit above $250 (25000 cents) needs approval. $250 exactly does not.
A decline has amount_cents 0 and needs_approval false. Amounts are never negative.

Call the write_file tool once with the complete file. Do not explain.`;

const TOOLS = [{
  type: "function",
  function: {
    name: "write_file",
    description: "Write a file in the project.",
    parameters: { type: "object", properties: { path: { type: "string" }, content: { type: "string" } }, required: ["path", "content"] },
  },
}];

type In = { price_cents: number; shipping_cents: number; delivered: string; today: string; final_sale: boolean; gift: boolean; defective: boolean; unused: boolean };
type Out = { action: string; amount_cents: number; needs_approval: boolean };
const base: In = { price_cents: 18000, shipping_cents: 0, delivered: "2026-12-01", today: "2026-12-14", final_sale: false, gift: false, defective: false, unused: true };
const CASES: { id: string; input: In; expect: Out }[] = [
  { id: "E1 day 13 refund less label", input: base, expect: { action: "refund", amount_cents: 17200, needs_approval: false } },
  { id: "E2 day 16 above $250", input: { ...base, price_cents: 42000, delivered: "2026-11-28" }, expect: { action: "refund", amount_cents: 41200, needs_approval: true } },
  { id: "E3 day 55 credit", input: { ...base, price_cents: 16000, delivered: "2026-10-20" }, expect: { action: "credit", amount_cents: 15200, needs_approval: false } },
  { id: "E4 defective", input: { ...base, price_cents: 4500, shipping_cents: 695, delivered: "2026-12-10", today: "2026-12-11", defective: true }, expect: { action: "replacement", amount_cents: 0, needs_approval: false } },
  { id: "E5 final sale", input: { ...base, price_cents: 2000, delivered: "2026-12-09", final_sale: true }, expect: { action: "decline", amount_cents: 0, needs_approval: false } },
  { id: "E7 gift credit", input: { ...base, price_cents: 9000, delivered: "2026-12-04", gift: true }, expect: { action: "credit", amount_cents: 8200, needs_approval: false } },
  { id: "day 30 inside", input: { ...base, delivered: "2026-11-14" }, expect: { action: "refund", amount_cents: 17200, needs_approval: false } },
  { id: "day 31 credit", input: { ...base, delivered: "2026-11-13" }, expect: { action: "credit", amount_cents: 17200, needs_approval: false } },
  { id: "day 61 decline", input: { ...base, delivered: "2026-10-14" }, expect: { action: "decline", amount_cents: 0, needs_approval: false } },
  { id: "$250 exactly", input: { ...base, price_cents: 25800 }, expect: { action: "refund", amount_cents: 25000, needs_approval: false } },
  { id: "defective final sale day 100", input: { ...base, delivered: "2026-09-05", final_sale: true, defective: true, unused: false }, expect: { action: "replacement", amount_cents: 0, needs_approval: false } },
  { id: "shipping not refunded", input: { ...base, shipping_cents: 500 }, expect: { action: "refund", amount_cents: 17200, needs_approval: false } },
];

for (const p of Object.values(P)) process.env[p.keyEnv] ??= "dummy-replaced-by-proxy";
const work = mkdtempSync(join(tmpdir(), "builder-trial-"));
const scrub = (s: string) => s.replace(/org_[A-Za-z0-9]+/g, "org_…").replace(/(project|account)[ _-]?id[^,}]*/gi, "$1 id …");

async function trial(provider: Provider, model: string, run: number) {
  const t0 = Date.now();
  const record: Record<string, unknown> = { provider: provider.name, model, run, at: new Date().toISOString() };
  try {
    if (provider.name === "gemini") return await geminiNative(model, record, t0);
    const response = await fetch(`${provider.base}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(provider.noAuthHeader ? {} : { authorization: `Bearer ${process.env[provider.keyEnv]}` }) },
      body: JSON.stringify({ model, messages: [{ role: "user", content: TASK }], tools: TOOLS, tool_choice: "auto", max_tokens: 8192 }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    record.seconds = Math.round((Date.now() - t0) / 100) / 10;
    record.http_status = response.status;
    record.rate_limit_headers = Object.fromEntries([...response.headers].filter(([k]) => /ratelimit|retry-after/i.test(k)));
    const text = await response.text();
    if (!response.ok) return { ...record, outcome: "http_error", error: scrub(text).slice(0, 300) };
    const body = JSON.parse(text);
    record.usage = body.usage ?? null;
    const message = body.choices?.[0]?.message ?? {};
    const toolCall = message.tool_calls?.find((c: { function?: { name?: string } }) => c.function?.name === "write_file");
    let content: string | undefined;
    if (toolCall) {
      record.used_tool = true;
      content = JSON.parse(toolCall.function.arguments).content;
    } else {
      record.used_tool = false;
      // Some models answer with the code as text instead of calling the tool. Graded too, but marked.
      content = /```(?:ts|typescript)?\n([\s\S]*?)```/.exec(message.content ?? "")?.[1];
    }
    return await grade(content, provider.name, model, run, record);
  } catch (error) {
    return { ...record, seconds: Math.round((Date.now() - t0) / 100) / 10, outcome: "network_or_timeout", error: scrub(String((error as Error).message)).slice(0, 200) };
  }
}

async function grade(content: string | undefined, providerName: string, model: string, run: number, record: Record<string, unknown>) {
  {
    if (!content) return { ...record, outcome: "no_code" };
    const file = join(work, `${providerName}-${model.replace(/[^a-z0-9.-]/gi, "_")}-${run}.ts`);
    writeFileSync(file, content);
    let decide: (i: In) => Out;
    try {
      decide = (await import(pathToFileURL(file).href)).decide;
      if (typeof decide !== "function") throw new Error("no decide export");
    } catch (error) {
      return { ...record, outcome: "code_does_not_load", error: String((error as Error).message).slice(0, 200) };
    }
    const failed: string[] = [];
    for (const c of CASES) {
      try {
        const got = decide(structuredClone(c.input));
        if (got.action !== c.expect.action || got.amount_cents !== c.expect.amount_cents || got.needs_approval !== c.expect.needs_approval) failed.push(c.id);
      } catch {
        failed.push(c.id);
      }
    }
    return { ...record, outcome: "graded", cases_passed: CASES.length - failed.length, cases_total: CASES.length, failed };
  }
}

// Gemini through Google's own endpoint, with the same task and the same write_file tool.
async function geminiNative(model: string, record: Record<string, unknown>, t0: number) {
  const key = process.env.GEMINI_API_KEY && !process.env.GEMINI_API_KEY.startsWith("dummy") ? { "x-goog-api-key": process.env.GEMINI_API_KEY } : {};
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", ...key },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: TASK }] }],
      tools: [{ functionDeclarations: [{ name: "write_file", description: TOOLS[0].function.description, parameters: TOOLS[0].function.parameters }] }],
      generationConfig: { maxOutputTokens: 8192 },
    }),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  record.seconds = Math.round((Date.now() - t0) / 100) / 10;
  record.http_status = response.status;
  record.rate_limit_headers = Object.fromEntries([...response.headers].filter(([k]) => /ratelimit|retry-after/i.test(k)));
  const text = await response.text();
  if (!response.ok) return { ...record, outcome: "http_error", error: scrub(text).slice(0, 300) };
  const body = JSON.parse(text);
  record.usage = body.usageMetadata ?? null;
  const parts: { functionCall?: { name: string; args: { content?: string } }; text?: string }[] = body.candidates?.[0]?.content?.parts ?? [];
  const call = parts.find((p) => p.functionCall?.name === "write_file");
  record.used_tool = Boolean(call);
  const content = call?.functionCall?.args?.content ?? /```(?:ts|typescript)?\n([\s\S]*?)```/.exec(parts.map((p) => p.text ?? "").join(""))?.[1];
  return grade(content, "gemini", model, record.run as number, record);
}

// Runs go model by model, all models at once per round, so one slow model does not hold up the rest.
const results: unknown[] = [];
for (let run = 1; run <= RUNS; run++) {
  const round = await Promise.all(MODELS.filter(([, m]) => !ONLY || m.includes(ONLY)).map(([p, m]) => trial(p, m, run)));
  results.push(...round);
  for (const r of round as Record<string, unknown>[]) console.log(`${r.model} run ${r.run}: ${r.outcome} ${r.cases_passed ?? ""}/${r.cases_total ?? ""} ${r.seconds}s tool=${r.used_tool}`);
}
const dir = new URL("../records/builder-trial/", import.meta.url);
mkdirSync(dir, { recursive: true });
const out = new URL(`${new Date().toISOString().replace(/[:.]/g, "-")}.json`, dir);
writeFileSync(out, JSON.stringify({ task: TASK, cases: CASES, results }, null, 2) + "\n");
console.log(`saved ${out.pathname}`);
