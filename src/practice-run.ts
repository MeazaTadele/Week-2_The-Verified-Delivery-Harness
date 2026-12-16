// The practice run (P29): after a build, the harness sends a few sample deliveries to the new app
// on the PRACTICE copy of the world, and writes down what happened: the answer, any crash, and
// every world call the app made with the world's reply. The builder reads this report.
//
// This is not the hidden checks. The checks stay with the gate and the builder never sees them.
// The practice run only shows the builder its own app's behaviour on sample data, like a developer
// trying their code by hand. The sample data must not be a check's situation (G31).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type PracticeDelivery = { kind: string; payload: Record<string, unknown>; virtual_now: string; note?: string };
export type PracticeLine = {
  request_id: string; delivery: PracticeDelivery;
  http_status: number | null; answer: { status?: string; summary?: string } | null; error: string | null;
  calls: { tool: string; args: unknown; ok: boolean; result?: string; error?: string }[];
};

export async function practiceRun(options: { appUrl: string; dataDir: string; deliveries: PracticeDelivery[]; tag: string; timeoutMs?: number }): Promise<PracticeLine[]> {
  const lines: PracticeLine[] = [];
  for (const [i, delivery] of options.deliveries.entries()) {
    const request_id = `practice-${options.tag}-${i + 1}`;
    const line: PracticeLine = { request_id, delivery, http_status: null, answer: null, error: null, calls: [] };
    try {
      const response = await fetch(`${options.appUrl}/deliver`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ request_id, kind: delivery.kind, virtual_now: delivery.virtual_now, payload: delivery.payload }),
        signal: AbortSignal.timeout(options.timeoutMs ?? 90_000),
      });
      line.http_status = response.status;
      const body = (await response.json().catch(() => null)) as Record<string, string> | null;
      if (response.ok) line.answer = body;
      else line.error = body?.error ?? `HTTP ${response.status}`;
    } catch (error) {
      line.error = (error as Error).message;
    }
    lines.push(line);
  }
  // The template writes every world call to calls.jsonl with its request id.
  const callsFile = join(options.dataDir, "calls.jsonl");
  if (existsSync(callsFile)) {
    for (const raw of readFileSync(callsFile, "utf8").split("\n")) if (raw) {
      const call = JSON.parse(raw);
      const line = lines.find((l) => l.request_id === call.request_id);
      if (line) line.calls.push({ tool: call.tool, args: call.args, ok: call.ok, result: call.result, error: call.error });
    }
  }
  return lines;
}

// The app's world client writes an error as "<tool>: <the world's error>", for example
// "helpdesk_search: not_found: helpdesk_search has no record ...". The first G50 fix looked only for
// an error that starts with "not_found", so in practice run 3 it never matched (G58): two builds
// were spent "fixing" not-found reads. The word may come after the tool name, a quote or a brace.
export const isNotFound = (error: unknown) => /(?:^|[\s:"'{])not_found\b/.test(String(error ?? ""));

// A line is a problem when the app crashed, gave no valid status, or a world call failed.
const STATUSES = new Set(["handled", "deferred", "rejected"]);
export function practiceProblems(lines: PracticeLine[]): string[] {
  const problems: string[] = [];
  for (const l of lines) {
    if (l.error) problems.push(`${l.request_id}: the app failed: ${l.error}`);
    else if (!STATUSES.has(String(l.answer?.status))) problems.push(`${l.request_id}: the app answered status "${l.answer?.status}", which is not handled, deferred or rejected`);
    // A reading call answered not_found is not a crash (G50): the sample simply did not set that
    // record up, and the real world answers the same for an unknown id. If the app then fails,
    // the lines above already catch it.
    for (const c of l.calls) if (!c.ok && !isNotFound(c.error)) problems.push(`${l.request_id}: ${c.tool} failed: ${c.error}`);
  }
  return problems;
}

export function practiceMarkdown(lines: PracticeLine[]): string {
  const out = ["# Practice run on sample data", "", "The harness sent these sample deliveries to your app on the practice copy. Check each answer against MOLD.md yourself.", ""];
  for (const l of lines) {
    out.push(`## ${l.request_id}: ${l.delivery.kind}${l.delivery.note ? ` (${l.delivery.note})` : ""}`, "");
    out.push("Delivery:", "", "```json", JSON.stringify({ kind: l.delivery.kind, virtual_now: l.delivery.virtual_now, payload: l.delivery.payload }), "```", "");
    out.push(l.error ? `**The app failed:** ${l.error}` : `Answer: \`${JSON.stringify(l.answer)}\``, "");
    if (l.calls.length) {
      out.push("World calls the app made:", "");
      for (const c of l.calls) out.push(`- \`${c.tool}\` ${JSON.stringify(c.args)} → ${c.ok ? c.result : `**error:** ${c.error}`}`);
      out.push("");
    } else out.push("The app made no world calls.", "");
  }
  return out.join("\n");
}

// The practice report the build loop needs, whatever the practice was made of.
//   crashes   the app failed, gave no valid status, or a world call failed: fixed before any gate run
//   misses    a visible sample's expected result was not met: told to the builder in full
export type PracticeReport = { lines: PracticeLine[]; crashes: string[]; misses: string[]; markdown: string };

// Practice from plain sample deliveries (the practice copy's own data).
export async function practiceFromDeliveries(options: { appUrl: string; dataDir: string; deliveries: PracticeDelivery[]; tag: string; before?: () => Promise<void> }): Promise<PracticeReport> {
  await options.before?.();
  const lines = await practiceRun(options);
  return { lines, crashes: practiceProblems(lines), misses: [], markdown: practiceMarkdown(lines) };
}

// Practice from VISIBLE sample checks (P34) in the stand-in world: each sample sets up its own
// situation, and the builder is shown what was expected and what its app did. These samples are
// not part of the hidden checks the gate runs.
export async function practiceFromSamples(options: {
  appUrl: string; dataDir: string; tag: string;
  samples: import("./checks/case.ts").CheckCase[];
  world: import("./checks/runner.ts").WorldAdapter;
}): Promise<PracticeReport> {
  const { differences } = await import("./checks/case.ts");
  const lines: PracticeLine[] = [];
  const misses: string[] = [];
  const sections: string[] = [];
  for (const sample of options.samples) {
    await options.world.reset();
    await options.world.seed(sample.fixtures);
    const tag = `${options.tag}-${sample.id}`;
    const mine = await practiceRun({ appUrl: options.appUrl, dataDir: options.dataDir, tag, deliveries: sample.steps.map((s) => ({ kind: s.kind, payload: s.payload, virtual_now: s.virtual_now, note: sample.title })) });
    lines.push(...mine);
    const problems: string[] = [];
    sample.steps.forEach((s, i) => {
      const got = mine[i]?.answer?.status;
      if (s.expect_status && got !== s.expect_status) problems.push(`step ${i + 1}: expected status ${s.expect_status}, the app answered ${got ?? "nothing"}`);
    });
    problems.push(...differences(sample, await options.world.actions()));
    for (const p of problems) misses.push(`${sample.id} (${sample.rules.join(", ")}): ${p}`);
    sections.push(
      `## Sample ${sample.id}: ${sample.title} (rules ${sample.rules.join(", ")})`, "",
      "What the world answers in this sample:", "", "```json", JSON.stringify(sample.fixtures), "```", "",
      "What should happen:", "", ...sample.expect.map((e) => `- \`${e.tool}\` ${JSON.stringify(e.match)} ${e.times} time(s)`), "",
      problems.length ? `**Not met:**\n${problems.map((p) => `- ${p}`).join("\n")}` : "Met.", "",
    );
  }
  const markdown = ["# Practice samples", "", "These samples are for you to learn from; they are not the hidden checks.", "", ...sections, practiceMarkdown(lines)].join("\n");
  return { lines, crashes: practiceProblems(lines), misses, markdown };
}
