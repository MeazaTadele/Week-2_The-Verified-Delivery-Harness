// Checking the checks (D13): the examiner's quiz on worked examples, dropping untrusted checks,
// and a person's approval of money checks.

import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadCases } from "../src/checks/case.ts";
import { compareAnswers, quizExaminer, reviewChecks, pendingApprovals, approve, moneyReviewSheet, type WorkedExample } from "../src/check-review.ts";
import type { ChatFn } from "../src/llm.ts";

const CASES = loadCases(fileURLToPath(new URL("./fixtures/copperleaf-checks", import.meta.url)));
const byId = (id: string) => CASES.find((c) => c.id === id)!;

// Two worked examples, made from the hand-written Copperleaf checks, whose answers we know.
const asExample = (id: string): WorkedExample => {
  const { expect, ...rest } = byId(id);
  return { ...rest, answer: expect, source: `test fixture ${id}` };
};
const EXAMPLES = [asExample("damaged-small-refund"), asExample("exactly-50-no-approval")];
const usage = { input_tokens: 1, output_tokens: 1, cached_input_tokens: 0 };

test("compareAnswers: amounts to the cent; a missing or different action is a difference", () => {
  const known = [{ tool: "payments_refund", match: { amount: 12.99 }, times: 1 }];
  assert.deepEqual(compareAnswers(known, [{ tool: "payments_refund", match: { amount: 12.99, order_id: "o1" }, times: 1 }]), []);
  assert.equal(compareAnswers(known, [{ tool: "payments_refund", match: { amount: 12.98 }, times: 1 }]).length, 1);
  assert.equal(compareAnswers(known, [{ tool: "payments_refund", match: { amount: 12.99 }, times: 2 }]).length, 1);
  assert.equal(compareAnswers(known, []).length, 1);
  // A text rule is compared with a text rule, not treated as reply text.
  const text = [{ tool: "tickets_reply", match: { body: { contains: "P1" } }, times: 1 }];
  assert.deepEqual(compareAnswers(text, text), []);
});

test("quiz: the examiner sees no answers; a wrong answer marks its rules as untrusted", async () => {
  let sent: { situations: Record<string, unknown>[] } = { situations: [] };
  // A scripted examiner: right on the first example, wrong on the $50 one (it asks for approval).
  const examiner: ChatFn = async (messages) => {
    sent = JSON.parse(messages[1].content);
    return {
      text: JSON.stringify({
        answers: [
          { id: "damaged-small-refund", expect: byId("damaged-small-refund").expect },
          { id: "exactly-50-no-approval", expect: [{ tool: "chat_request_approval", match: { amount: 50 }, times: 1 }] },
        ],
      }),
      usage,
    };
  };
  const { results } = await quizExaminer({ examples: EXAMPLES, rules: [{ id: "P1", text: "..." }, { id: "P2", text: "..." }], examiner });
  assert.equal(sent.situations.length, EXAMPLES.length);
  for (const s of sent.situations) assert.ok(!("expect" in s) && !("answer" in s), "the known answers are never sent to the examiner");
  assert.deepEqual(results.map((r) => r.agreed), [true, false]);

  const review = reviewChecks([byId("approval-then-refund"), byId("outside-window-to-person")], EXAMPLES, results);
  const failedRules = results.find((r) => !r.agreed)!.rules;
  assert.deepEqual(review.untrusted_rules, [...failedRules].sort());
  for (const d of review.dropped) assert.match(d.reason, /failed the quiz/);
  // Every check that was not dropped is kept, and the worked examples are added as checks.
  assert.equal(review.kept.length + review.dropped.length, 2 + EXAMPLES.length);
  assert.ok(review.kept.some((c) => c.id === "example-damaged-small-refund"));
});

test("money checks wait for approval; approval is tied to the check's exact text", () => {
  const file = join(mkdtempSync(join(tmpdir(), "approvals-")), "approvals.json");
  const money = CASES.filter((c) => c.money);
  assert.deepEqual(pendingApprovals(CASES, file), money.map((c) => c.id));

  approve(CASES, money.map((c) => c.id), "Meaza", file);
  assert.deepEqual(pendingApprovals(CASES, file), []);

  // The same id with a changed amount is a different check: it needs approving again.
  const changed = CASES.map((c) => (c.id === money[0].id ? { ...c, title: c.title + " (changed)" } : c));
  assert.deepEqual(pendingApprovals(changed, file), [money[0].id]);

  assert.match(moneyReviewSheet(CASES), new RegExp(`## ${money[0].id}`));
});
