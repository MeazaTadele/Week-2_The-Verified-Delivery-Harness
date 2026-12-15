// The examiner (brief item 5; decisions D8, D9, D10): writes the checks from the mold.
//
// It is a different model from the builders and it never sees code. Its input pack holds:
//   the mold's rules, decisions and success measures; the kinds of delivery;
//   the world's tools and their input schemas; how a check case is written; and examples.
// It answers with check cases as data. Each case is validated; invalid ones are set aside
// with the reason, never silently dropped. Valid cases are written to the checks store,
// a folder the building agents are never given (where exactly it lives is still open).

import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { CheckCase } from "./checks/case.ts";
import { parseJsonReply, type ChatFn } from "./llm.ts";
import type { Mold } from "./mold.ts";
import type { Usage } from "./ledger.ts";

export type ExaminerInput = {
  mold: Mold;
  tools: { name: string; description?: string; inputSchema: unknown; outputSchema?: unknown }[];
  fixturesFormat: string; // how the world's starting data is described for this world
  examples?: unknown[]; // worked examples, e.g. from the scenario's brief
  examiner: ChatFn;
  storeDir: string; // the checks store for this product and mold version
};

export type ExaminerResult = { cases: CheckCase[]; rejected: { case: unknown; reason: string }[]; adjusted: { id: string; note: string }[]; usage: Usage };

const EXAMINER_RULES = `You are an independent examiner. You write checks that decide whether an app follows its client's rules. You never see the app's code.
Write at least one check per rule, including boundary cases (exactly on a limit, one cent or one day over), duplicate events, and anything where money moves.
Every check has exactly these fields: "id", "title" (one short sentence a person can read), "rules", "money", "fixtures", "steps", "expect".
- fixtures: the world's data before the check, written as fixtures_format says;
- steps: deliveries sent to the app, in order: {"kind","payload","virtual_now","expect_status"?};
- expect: what the app must have done in the world (only calls that change something are recorded, so never expect a read such as a "get"): {"tool","match":{argument: value or {"contains": "text"}},"times"}; times 0 means it must not happen.
Match only what the rules decide: amounts, ids of the order, line and ticket, statuses, and rule ids cited in text. Never match "idempotency_key" (the app chooses its own keys). For text the app writes, use {"contains": "..."} with a rule id or a short key word, never a whole sentence.
Statuses (the app's answer to the delivery): "handled" means the app finished its work, including declining politely, asking the customer for details or handing to a person; "deferred" means the app is waiting, for example for an approval; "rejected" means the delivery itself could not be processed. Use "expect_status" only where the rules make the status clear.
Dates: every rule about days uses the delivery's virtual_now; set virtual_now and the dates in the fixtures so the day count is exactly what you are testing.
Set "money": true when money moves. "rules" lists the rule ids the check covers. "id" uses lower case letters, digits and hyphens.
Shape of one check:
{"id":"exactly-on-limit","title":"Refund exactly on the limit needs no approval","rules":["R2"],"money":true,"fixtures":{...},"steps":[{"kind":"ticket.created","payload":{...},"virtual_now":"2026-01-01T10:00:00Z","expect_status":"handled"}],"expect":[{"tool":"...","match":{...},"times":1}]}
Reply with JSON only: {"cases":[...]}`;

export function inputPack(input: Omit<ExaminerInput, "examiner" | "storeDir">): string {
  const { mold } = input;
  return JSON.stringify(
    {
      client: mold.client_name,
      purpose: mold.purpose,
      rules: mold.rules.map((r) => ({ id: r.id, text: r.text })),
      decisions: mold.decisions.map((d) => ({ id: d.id, text: d.text })),
      success: mold.success.map((s) => ({ id: s.id, text: s.text })),
      delivery_kinds: mold.delivery_kinds,
      world_tools: input.tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema, output_schema: t.outputSchema })),
      fixtures_format: input.fixturesFormat,
      examples: input.examples ?? [],
    },
    null,
    2,
  );
}

// How a check's starting data is written for the stand-in world (D20). Passed as fixturesFormat.
export const STAND_IN_FIXTURES = `The checks run in a stand-in world made from the tools listed in world_tools.
"fixtures" says what the world's tools answer during the check:
  {"responses": [{"tool": "<a reading tool>", "match": {<argument>: <value>}, "result": {<what it returns, in its output_schema's shape>}}],
   "errors": [{"tool": "<tool>", "match": {...}, "error": "<error text, e.g. 503 service unavailable>", "times": 1}]}
- Give a response for every reading tool the app needs for the situation (the ticket, the order, the customer's history, ...).
  Use the exact field names and units of the tool's output_schema (amounts in the units the schema says, e.g. cents).
- "match" picks which call a response answers (e.g. {"order_id": "A-1001"}); leave it {} to answer every call of that tool.
- A tool that takes an idempotency_key changes something; it answers {"ok": true} unless you give a response for it.
  Give one when the app needs its answer (e.g. an approval request returning {"approval_id": "ap-1"}).
- "errors" makes matching calls fail first (an outage, or a service refusing), then work.
- A reading call with no response fails with not_found, as a missing record would.`;

export async function examine(input: ExaminerInput): Promise<ExaminerResult> {
  const reply = await input.examiner(
    [
      { role: "system", content: EXAMINER_RULES },
      { role: "user", content: inputPack(input) },
    ],
    { json: true },
  );
  const raw = (parseJsonReply(reply.text) as { cases?: unknown[] }).cases ?? [];
  const ruleIds = new Set(input.mold.rules.map((r) => r.id));

  const cases: CheckCase[] = [];
  const rejected: ExaminerResult["rejected"] = [];
  const adjusted: ExaminerResult["adjusted"] = [];
  for (const candidate of raw) {
    const parsed = CheckCase.safeParse(candidate);
    if (!parsed.success) {
      rejected.push({ case: candidate, reason: parsed.error.message });
      continue;
    }
    const unknownRules = parsed.data.rules.filter((r) => !ruleIds.has(r));
    if (unknownRules.length) {
      rejected.push({ case: candidate, reason: `cites rules not in the mold: ${unknownRules.join(", ")}` });
      continue;
    }
    if (cases.some((c) => c.id === parsed.data.id)) {
      rejected.push({ case: candidate, reason: `duplicate id ${parsed.data.id}` });
      continue;
    }
    // The app chooses its own idempotency keys, so a check cannot know them in advance.
    // The harness removes such a match and records that it did (never silently).
    for (const e of parsed.data.expect) {
      if ("idempotency_key" in e.match) {
        delete e.match.idempotency_key;
        adjusted.push({ id: parsed.data.id, note: `removed idempotency_key from the ${e.tool} match` });
      }
    }
    cases.push(parsed.data);
  }

  rmSync(join(input.storeDir, "cases"), { recursive: true, force: true });
  mkdirSync(join(input.storeDir, "cases"), { recursive: true });
  for (const c of cases) writeFileSync(join(input.storeDir, "cases", `${c.id}.json`), JSON.stringify(c, null, 2) + "\n");
  writeFileSync(
    join(input.storeDir, "examiner-output.json"),
    JSON.stringify({ at: new Date().toISOString(), mold_version: input.mold.version, accepted: cases.map((c) => c.id), rejected, adjusted }, null, 2),
  );
  return { cases, rejected, adjusted, usage: reply.usage };
}

// Some checks are shown to the builder as practice samples (P34); the rest stay hidden for the gate.
// Every rule keeps at least one hidden check, and money checks are never shown, so the gate still
// covers every rule and every money rule is judged only by checks the builder never saw.
export function splitVisible(cases: CheckCase[], share = 0.3): { visible: CheckCase[]; hidden: CheckCase[] } {
  const sorted = [...cases].sort((a, b) => a.id.localeCompare(b.id));
  const target = Math.floor(sorted.length * share);
  const visible: CheckCase[] = [];
  for (const c of sorted) {
    if (visible.length >= target) break;
    if (c.money) continue;
    const remaining = sorted.filter((x) => x !== c && !visible.includes(x));
    if (c.rules.every((r) => remaining.some((x) => x.rules.includes(r)))) visible.push(c);
  }
  return { visible, hidden: sorted.filter((c) => !visible.includes(c)) };
}
