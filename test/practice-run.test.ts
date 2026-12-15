import { test } from "node:test";
import assert from "node:assert/strict";
import { practiceProblems, practiceMarkdown, type PracticeLine } from "../src/practice-run.ts";

const delivery = { kind: "ticket.created", payload: { ticket_id: "pt-1" }, virtual_now: "2026-12-13T10:00:00Z" };
const good: PracticeLine = { request_id: "p-1", delivery, http_status: 200, answer: { status: "handled", summary: "ok" }, error: null, calls: [{ tool: "tickets_get", args: { ticket_id: "pt-1" }, ok: true, result: '{"order_id":"po-1"}' }] };
const crashed: PracticeLine = { request_id: "p-2", delivery, http_status: 500, answer: null, error: "judge answered 400", calls: [] };
const badCall: PracticeLine = { ...good, request_id: "p-3", calls: [{ tool: "payments_refund", args: { amount: null }, ok: false, error: "amount must be a number" }] };
const badStatus: PracticeLine = { ...good, request_id: "p-4", answer: { status: "done" } };

test("a crash, a failed world call and an unknown status are problems; a clean answer is not", () => {
  assert.deepEqual(practiceProblems([good]), []);
  const problems = practiceProblems([crashed, badCall, badStatus]);
  assert.equal(problems.length, 3);
  assert.match(problems[0], /judge answered 400/);
  assert.match(problems[1], /payments_refund failed/);
  assert.match(problems[2], /"done"/);
});

test("the report shows the builder each delivery, its answer and the world's real replies", () => {
  const text = practiceMarkdown([good, crashed]);
  assert.match(text, /"order_id":"po-1"/);
  assert.match(text, /The app failed:\*\* judge answered 400/);
});
