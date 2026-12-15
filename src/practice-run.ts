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

// A line is a problem when the app crashed, gave no valid status, or a world call failed.
const STATUSES = new Set(["handled", "deferred", "rejected"]);
export function practiceProblems(lines: PracticeLine[]): string[] {
  const problems: string[] = [];
  for (const l of lines) {
    if (l.error) problems.push(`${l.request_id}: the app failed: ${l.error}`);
    else if (!STATUSES.has(String(l.answer?.status))) problems.push(`${l.request_id}: the app answered status "${l.answer?.status}", which is not handled, deferred or rejected`);
    for (const c of l.calls) if (!c.ok) problems.push(`${l.request_id}: ${c.tool} failed: ${c.error}`);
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
