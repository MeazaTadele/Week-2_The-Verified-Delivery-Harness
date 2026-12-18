// Option (b) for gap G108, chosen by Meaza on 18 Dec 2026 (P124).
//
// What went wrong: in Larkspur run 1 the gate released an app that never moved money. Every check
// that expected a refund or a credit had been set aside, and the 4 checks left (spoiled food with
// no photo moves no money; three scheduled jobs do nothing) could all be passed by an app that does
// nothing at all.
//
// What this does: when the gate says "release" but no passing check expects the app to call a tool
// that changes something (a tool whose input has an idempotency_key: a refund, a credit, a skip, a
// reply...) at least once, the harness does not release on its own. It writes the question to
// release.json and waits for a person, who answers with `npm run approve -- <product_id>`:
//   r = release anyway (the app goes live as it is)
//   b = rebuild (the build counts as blocked; the person's reason goes to the coding agent)
// With no answer in time, the build is released: an app that answers is better than none.
//
// Where it stops holding: a check that expects only a customer reply counts as "acting", so an app
// that replies but never refunds can still pass this test. And the person decides without seeing the
// app run: they see which checks passed and which rules have no check.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import type { CheckCase } from "./checks/case.ts";

export type ReleaseQuestion = {
  version: string;
  attempt: number;
  max_attempts: number;
  asked_at: string;
  passed: { id: string; title: string; rules: string[] }[];
  set_aside: string[];
  rules_without_check: string[];
  decision?: "release" | "rebuild";
  by?: string;
  at?: string;
  reason?: string;
};

// Replies, status changes and team posts are left out: almost every check expects one, so they
// prove nothing about the real work (a refund, a credit, a box change, an approval request).
const REPLY_ONLY = /(^|_)(reply|set_status|status|post|log|note|comment)$/;

// The passing checks that expect at least one call of a tool that changes something (other than a
// reply, a status or a post). Empty means an app that does nothing could have passed them all.
export function actingChecks(cases: CheckCase[], changingTools: Set<string>): string[] {
  return cases
    .filter((c) => c.expect.some((e) => e.times >= 1 && changingTools.has(e.tool) && !REPLY_ONLY.test(e.tool)))
    .map((c) => c.id);
}

// The attempt number in a version such as "1.0.0-try-3" (1 when there is none).
export function attemptOf(version: string): number {
  const m = /-try-(\d+)$/.exec(version);
  return m ? Number(m[1]) : 1;
}

export function readRelease(file: string): ReleaseQuestion[] {
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as ReleaseQuestion[]) : [];
}

export function askRelease(file: string, q: Omit<ReleaseQuestion, "asked_at">): void {
  const all = readRelease(file).filter((e) => e.decision); // an older unanswered question is replaced
  all.push({ ...q, asked_at: new Date().toISOString() });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(all, null, 2) + "\n");
}

export function answerRelease(file: string, version: string, decision: "release" | "rebuild", who: string, reason: string): void {
  const all = readRelease(file);
  const open = all.find((e) => e.version === version && !e.decision);
  if (!open) return;
  Object.assign(open, { decision, by: who, at: new Date().toISOString(), reason });
  writeFileSync(file, JSON.stringify(all, null, 2) + "\n");
}

export function releaseDecision(file: string, version: string): ReleaseQuestion | null {
  const entry = readRelease(file).filter((e) => e.version === version && e.decision).at(-1);
  return entry ?? null;
}

// What the person reads before answering (printed by the approve script).
export function releaseSheet(q: ReleaseQuestion): string {
  const last = q.attempt >= q.max_attempts;
  return [
    `# Build ${q.version} passed the gate, but no passing check shows it moving money or changing anything`,
    "",
    "An app that does nothing at all would also have passed these checks (Larkspur run 1 went live like this and refunded nobody).",
    "",
    "Checks it passed:",
    ...(q.passed.length ? q.passed.map((p) => `- ${p.id} (${p.rules.join(", ")}): ${p.title}`) : ["- none"]),
    "",
    `Checks set aside by a person: ${q.set_aside.length ? q.set_aside.join(", ") : "none"}`,
    `Rules with no check at all: ${q.rules_without_check.length ? q.rules_without_check.join(", ") : "none"}`,
    "",
    `This is build attempt ${q.attempt} of ${q.max_attempts}.`,
    last
      ? "**This is the last attempt: if you choose rebuild, NO app goes live for this order.**"
      : `A rebuild uses one more attempt (${q.max_attempts - q.attempt} left after this one).`,
  ].join("\n");
}
