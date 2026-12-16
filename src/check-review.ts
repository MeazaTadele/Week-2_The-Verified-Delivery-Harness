// Checking the checks before they gate (decision D13).
//
// The examiner is a model, and the examiner trial showed its checks are often wrong.
// Before its checks may block a release, the harness:
//   1. QUIZ: gives the examiner each worked example's situation WITHOUT the answer, asks what
//      the app must do, and compares that with the known answer (amounts to the cent).
//   2. FILTER: where the examiner got an example wrong, its other checks on that example's rules
//      are not trusted: they are dropped, and the reason is recorded. Never silently.
//   3. ADD: the worked examples themselves become checks, because their answers are known.
//   4. APPROVE: every check that moves money waits for Meaza's approval before it can gate.
//      An approval is tied to the exact text of the check (a hash), so a changed check needs
//      approving again.

import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { CheckCase, Expectation, valueMatches } from "./checks/case.ts";
import { parseJsonReply, type ChatFn } from "./llm.ts";
import type { Usage } from "./ledger.ts";

// A worked example: a situation whose correct result is already known (e.g. E1-E10 in the brief).
export type WorkedExample = Omit<CheckCase, "expect"> & {
  answer: Expectation[];
  source: string; // where the known answer comes from, e.g. "brief, Halden Trail, E2"
};

export type QuizResult = { example_id: string; rules: string[]; agreed: boolean; differences: string[] };

// Every way the examiner's answer differs from the known answer. Empty = agreed.
// Each known expectation must be in the examiner's answer: same tool, same number of times,
// and every argument the known answer names must match.
// Here both sides are expectations, not real actions: a {"contains": ...} rule on one side is
// compared with the same kind of rule on the other, not as if it were the app's reply text.
function sameExpectedValue(known: unknown, given: unknown): boolean {
  if (known && typeof known === "object") return JSON.stringify(known).toLowerCase() === JSON.stringify(given).toLowerCase();
  return valueMatches(known, given);
}

export function compareAnswers(known: Expectation[], given: Expectation[]): string[] {
  const found = (k: Expectation) =>
    given.some((g) => g.tool === k.tool && g.times === k.times && Object.entries(k.match).every(([key, v]) => sameExpectedValue(v, g.match[key])));
  return known.filter((k) => !found(k)).map((k) => `expected ${k.tool} ${JSON.stringify(k.match)} ${k.times} time(s); the examiner said otherwise`);
}

const QUIZ_RULES = `You are the same independent examiner. For each situation, say what the app must have done in the world afterwards, following the client's rules.
Use the same "expect" form as in your checks: [{"tool","match":{argument: value},"times"}]; times 0 means it must not happen. Only calls that change something.
Reply with JSON only: {"answers":[{"id": "<situation id>", "expect": [...]}]}`;

export async function quizExaminer(input: {
  examples: WorkedExample[];
  rules: { id: string; text: string }[];
  examiner: ChatFn;
}): Promise<{ results: QuizResult[]; usage: Usage }> {
  const situations = input.examples.map(({ id, title, fixtures, steps }) => ({ id, title, fixtures, steps }));
  const reply = await input.examiner(
    [
      { role: "system", content: QUIZ_RULES },
      { role: "user", content: JSON.stringify({ rules: input.rules, situations }, null, 2) },
    ],
    { json: true },
  );
  const answers = (parseJsonReply(reply.text) as { answers?: { id?: string; expect?: unknown }[] }).answers ?? [];
  const results = input.examples.map((ex) => {
    const raw = answers.find((a) => a.id === ex.id)?.expect;
    const parsed = Expectation.array().safeParse(raw ?? []);
    const differences = !raw
      ? ["the examiner gave no answer for this example"]
      : !parsed.success
        ? [`the examiner's answer was not in the right form: ${parsed.error.message.slice(0, 200)}`]
        : compareAnswers(ex.answer, parsed.data);
    return { example_id: ex.id, rules: ex.rules, agreed: differences.length === 0, differences };
  });
  return { results, usage: reply.usage };
}

export type Review = {
  kept: CheckCase[]; // the checks that may gate: trusted examiner checks + the worked examples
  dropped: { id: string; reason: string }[];
  untrusted_rules: string[];
};

export function reviewChecks(examinerCases: CheckCase[], examples: WorkedExample[], quiz: QuizResult[]): Review {
  const untrusted = [...new Set(quiz.filter((q) => !q.agreed).flatMap((q) => q.rules))].sort();
  const kept: CheckCase[] = [];
  const dropped: Review["dropped"] = [];
  for (const c of examinerCases) {
    const bad = c.rules.filter((r) => untrusted.includes(r));
    if (bad.length) dropped.push({ id: c.id, reason: `the examiner failed the quiz on rule(s) ${bad.join(", ")}` });
    else kept.push(c);
  }
  for (const ex of examples) {
    const { answer, source: _source, ...rest } = ex;
    kept.push(CheckCase.parse({ ...rest, id: `example-${ex.id}`, expect: answer }));
  }
  return { kept, dropped, untrusted_rules: untrusted };
}

// ---- Meaza's approval of money checks ----

export function caseHash(c: CheckCase): string {
  return createHash("sha256").update(JSON.stringify(c)).digest("hex").slice(0, 16);
}

// One entry per check: Meaza's decision on the check's exact text (its fingerprint).
// "approved" (an entry with no decision, from before 16 Dec, counts as approved) or "set_aside":
// a set-aside check no longer gates, and the reason is kept (P59: before this, a "no" left the gate
// waiting for ever).
type Decision = { hash: string; approved_by: string; at: string; decision?: "approved" | "set_aside"; reason?: string };
type Approvals = Record<string, Decision>;

function readApprovals(file: string): Approvals {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Approvals) : {};
}
function writeApprovals(file: string, approvals: Approvals): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(approvals, null, 2) + "\n");
}

// Money checks with no decision, or whose text changed since the decision.
export function pendingApprovals(cases: CheckCase[], file: string): string[] {
  const approvals = readApprovals(file);
  return cases.filter((c) => c.money && approvals[c.id]?.hash !== caseHash(c)).map((c) => c.id);
}

// Records that a person approved these checks exactly as they are now.
export function approve(cases: CheckCase[], ids: string[], who: string, file: string): void {
  const approvals = readApprovals(file);
  for (const c of cases.filter((x) => ids.includes(x.id))) approvals[c.id] = { hash: caseHash(c), approved_by: who, at: new Date().toISOString(), decision: "approved" };
  writeApprovals(file, approvals);
}

// Records that a person set these checks aside, with the reason (P59).
export function setAside(cases: CheckCase[], ids: string[], who: string, reason: string, file: string): void {
  const approvals = readApprovals(file);
  for (const c of cases.filter((x) => ids.includes(x.id))) approvals[c.id] = { hash: caseHash(c), approved_by: who, at: new Date().toISOString(), decision: "set_aside", reason };
  writeApprovals(file, approvals);
}

// The checks a person set aside (their text unchanged since).
export function setAsideIds(cases: CheckCase[], file: string): string[] {
  const approvals = readApprovals(file);
  return cases.filter((c) => approvals[c.id]?.decision === "set_aside" && approvals[c.id].hash === caseHash(c)).map((c) => c.id);
}

// The checks that still gate: every check a person has not set aside.
export function activeCases(cases: CheckCase[], file: string): CheckCase[] {
  const aside = new Set(setAsideIds(cases, file));
  return cases.filter((c) => !aside.has(c.id));
}

// ---- A check that keeps blocking (G55, P60) ----
// When the same single check is the only failure on two builds in a row, the harness asks Meaza:
// keep it (it goes on blocking) or set it aside. The question and the answer are kept in stuck.json.
type StuckEntry = { id: string; hash: string; asked_at: string; errors: string[]; warnings: string[]; decision?: "keep" | "set_aside"; by?: string; at?: string; reason?: string };

export function readStuck(file: string): StuckEntry[] {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as StuckEntry[]) : [];
}
export function askStuck(file: string, c: CheckCase, errors: string[], warnings: string[]): void {
  const all = readStuck(file).filter((e) => !(e.id === c.id && !e.decision));
  all.push({ id: c.id, hash: caseHash(c), asked_at: new Date().toISOString(), errors: errors.map((e) => e.slice(0, 600)), warnings });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(all, null, 2) + "\n");
}
export function answerStuck(file: string, id: string, decision: "keep" | "set_aside", who: string, reason: string): void {
  const all = readStuck(file);
  const open = all.find((e) => e.id === id && !e.decision);
  if (!open) return;
  Object.assign(open, { decision, by: who, at: new Date().toISOString(), reason });
  writeFileSync(file, JSON.stringify(all, null, 2) + "\n");
}
export function stuckDecision(file: string, c: CheckCase): "keep" | "set_aside" | null {
  const entry = readStuck(file).filter((e) => e.id === c.id && e.hash === caseHash(c)).at(-1);
  return entry?.decision ?? null;
}

// A plain-language sheet of the money checks, for a person to read before approving.
export function moneyReviewSheet(cases: CheckCase[], warnings: Record<string, string[]> = {}): string {
  const lines = ["# Money checks to read before approving", ""];
  for (const c of cases.filter((x) => x.money)) {
    lines.push(`## ${c.id} (${c.rules.join(", ")})`, "", c.title, "");
    for (const w of warnings[c.id] ?? []) lines.push(`- **Warning:** ${w}`);
    // What each delivery carries is shown too: in practice run 3 the approval.decided step's
    // approval_id could only be checked by opening the check's file.
    for (const s of c.steps) lines.push(`- Sends \`${s.kind}\` ${JSON.stringify(s.payload)} at ${s.virtual_now}${s.expect_status ? `, expects the answer "${s.expect_status}"` : ""}`);
    for (const e of c.expect) lines.push(`- Then \`${e.tool}\` ${JSON.stringify(e.match)} must happen ${e.times} time(s)`);
    lines.push(`- Fingerprint: ${caseHash(c)}`, "");
  }
  return lines.join("\n");
}
