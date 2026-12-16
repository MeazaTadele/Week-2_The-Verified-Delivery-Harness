// The agreement filter (D14, P19; C11 cause C) and the fixes for C11 causes A, B and D.
import { test } from "node:test";
import assert from "node:assert/strict";
import { agreementFilter, disagreements, outcomeOf } from "../src/agreement.ts";
import { citesRules, stripUnstated } from "../src/examiner.ts";
import { differences, type CheckCase } from "../src/checks/case.ts";
import { startJudge } from "../src/judge.ts";
import type { ChatFn } from "../src/llm.ts";

// Trial 12's r9: a $55 refund with no approval, against "above $50 waits for Lena".
const r9: CheckCase = {
  id: "r9", title: "t", rules: ["R4"], money: true, fixtures: {},
  steps: [{ kind: "ticket.created", payload: { ticket_id: "t" }, virtual_now: "2026-08-10T10:00:00Z", expect_status: "handled" }],
  expect: [{ tool: "payments_refund", match: { amount: 55 }, times: 1 }],
};
const good: CheckCase = { ...r9, id: "good", steps: [{ ...r9.steps[0], expect_status: "deferred" }], expect: [{ tool: "chat_request_approval", match: { amount: 55 }, times: 1 }, { tool: "payments_refund", match: {}, times: 0 }] };

const reply = (predictions: unknown): ChatFn => async () => ({ text: JSON.stringify({ predictions }), usage: { input_tokens: 1, output_tokens: 1 } });

test("a check's own outcome: statuses, money and approval", () => {
  assert.deepEqual(outcomeOf(r9), { statuses: ["handled"], money: [55], approval: null });
  assert.deepEqual(outcomeOf(good), { statuses: ["deferred"], money: [], approval: true });
});

test("a reading tool with a money word in its name is not money (payments_get_order)", () => {
  const c: CheckCase = { ...r9, expect: [{ tool: "payments_get_order", match: { order_id: "o" }, times: 1 }, { tool: "payments_refund", match: { amount: 30 }, times: 1 }] };
  assert.deepEqual(outcomeOf(c).money, [30]);
});

test("the same amount in cents and in dollars is not a disagreement (P68)", () => {
  const c: CheckCase = { ...r9, steps: r9.steps.map((s) => ({ ...s, expect_status: undefined })), expect: [{ tool: "payments_refund", match: { amount: 25000 }, times: 1 }] };
  assert.deepEqual(disagreements(outcomeOf(c), { id: "r9", money: [250] }), []);
  assert.deepEqual(disagreements(outcomeOf(c), { id: "r9", money: [25000] }), []);
  assert.equal(disagreements(outcomeOf(c), { id: "r9", money: [200] }).length, 1);
});

test("a prediction that differs is reported in plain words", () => {
  const d = disagreements(outcomeOf(r9), { id: "r9", statuses: ["deferred"], money: [], approval_requested: true });
  assert.equal(d.length, 2); // status and money; the check says nothing about approval
});

test("a check that both predictions contradict is dropped; one they agree with is kept", async () => {
  const model = reply([{ id: "r9", statuses: ["deferred"], money: [], approval_requested: true }, { id: "good", statuses: ["deferred"], money: [], approval_requested: true }]);
  const r = await agreementFilter({ cases: [r9, good], moldText: "R4", model });
  assert.deepEqual(r.kept.map((c) => c.id), ["good"]);
  assert.equal(r.records.find((x) => x.id === "r9")?.disagree, 2);
});

test("one agreeing prediction is enough (2 of 3 votes)", async () => {
  let n = 0;
  const model: ChatFn = async () => ({ text: JSON.stringify({ predictions: [{ id: "r9", statuses: [n++ === 0 ? "handled" : "deferred"], money: n === 1 ? [55] : [] }] }), usage: { input_tokens: 0, output_tokens: 0 } });
  const r = await agreementFilter({ cases: [r9], moldText: "", model });
  assert.equal(r.kept.length, 1);
});

test("if the model is down, every check is kept and the failure is recorded", async () => {
  const r = await agreementFilter({ cases: [r9], moldText: "", model: async () => { throw new Error("HTTP 503"); } });
  assert.equal(r.kept.length, 1);
  assert.equal(r.rounds_run, 0);
  assert.equal(r.errors.length, 4); // two rounds, each with up to two extra tries in all

});

test("a broken reply is tried again, so both votes are counted", async () => {
  let n = 0;
  const model: ChatFn = async () => ({ text: n++ === 0 ? "not json" : JSON.stringify({ predictions: [{ id: "r9", statuses: ["deferred"], money: [] }] }), usage: { input_tokens: 0, output_tokens: 0 } });
  const r = await agreementFilter({ cases: [r9], moldText: "", model });
  assert.equal(r.rounds_run, 2);
  assert.equal(r.records[0].disagree, 2);
});

test("cause A: a read counts if it happened at least once; a changing call is counted exactly", () => {
  const c: CheckCase = { ...r9, expect: [{ tool: "payments_get_order", match: { order_id: "o" }, times: 1 }, { tool: "payments_refund", match: {}, times: 1 }] };
  const reads = [{ tool: "payments_get_order", args: { order_id: "o" }, read: true }, { tool: "payments_get_order", args: { order_id: "o" }, read: true }];
  assert.deepEqual(differences(c, [...reads, { tool: "payments_refund", args: {} }]), []);
  assert.equal(differences(c, [...reads, { tool: "payments_refund", args: {} }, { tool: "payments_refund", args: {} }]).length, 1);
});

test("cause B: a rule id in a reply is kept only when the mold asks replies to name the rule", () => {
  const check = (): CheckCase => ({ ...r9, expect: [{ tool: "tickets_reply", match: { body: { contains: "R8" } }, times: 1 }] });
  const plain = JSON.stringify([{ id: "R8", text: "Reply that we cannot refund it. It never mentions internal rule text." }]).toLowerCase();
  const citing = JSON.stringify([{ id: "R8", text: "Replies name the clause they rest on." }]).toLowerCase();
  assert.equal(citesRules(plain), false);
  assert.equal(citesRules(citing), true);
  const a = check(); stripUnstated(a, plain, []); assert.deepEqual(a.expect[0].match, {});
  const b = check(); stripUnstated(b, citing, []); assert.deepEqual(b.expect[0].match, { body: { contains: "R8" } });
});

test("cause D: the judge gives the same answer to the same question about the same text", async () => {
  let calls = 0;
  const answers = ["yes", "no"];
  const chat = Object.assign((async () => ({ text: JSON.stringify({ answer: answers[calls++] }), usage: { input_tokens: 0, output_tokens: 0 } })) as ChatFn, { lastModel: () => "m" });
  const seen: boolean[] = [];
  const judge = await startJudge({ chat, onJudgement: (j) => seen.push(Boolean(j.cached)) });
  const ask = async () => (await (await fetch(judge.url, { method: "POST", body: JSON.stringify({ question: "damaged?", text: "Damaged arrival", options: ["yes", "no"] }) })).json()).answer;
  assert.equal(await ask(), "yes");
  assert.equal(await ask(), "yes");
  assert.equal(calls, 1);
  assert.deepEqual(seen, [false, true]);
  judge.server.close();
});
