// The fixes after practice run 1 (16 Dec): checks set aside by a person (P59), the stuck-check
// question (P60), fields the real tool does not return (P61), world events sent as webhooks (P62),
// and not-found reads that are not crashes (G50).

import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CheckCase } from "../src/checks/case.ts";
import { runCase } from "../src/checks/runner.ts";
import { activeCases, answerStuck, approve, askStuck, pendingApprovals, setAside, setAsideIds, stuckDecision } from "../src/check-review.ts";
import { unnamedFields } from "../src/examiner.ts";
import { practiceProblems, type PracticeLine } from "../src/practice-run.ts";

const check = (id: string, extra: Partial<CheckCase> = {}): CheckCase => CheckCase.parse({
  id, title: id, rules: ["R1"], money: true, fixtures: {},
  steps: [{ kind: "ticket.created", payload: { ticket_id: "t1" }, virtual_now: "2026-04-01T12:00:00Z" }],
  expect: [{ tool: "payments_refund", match: { amount: 100 }, times: 1 }], ...extra,
});

test("a money check answered n is set aside with its reason: it stops waiting and stops gating", () => {
  const file = join(mkdtempSync(join(tmpdir(), "aside-")), "approvals.json");
  const cases = [check("a"), check("b")];
  approve(cases, ["a"], "Meaza", file);
  assert.deepEqual(pendingApprovals(cases, file), ["b"]);
  setAside(cases, ["b"], "Meaza", "uses a field the tool does not return", file);
  assert.deepEqual(pendingApprovals(cases, file), []);
  assert.deepEqual(setAsideIds(cases, file), ["b"]);
  assert.deepEqual(activeCases(cases, file).map((c) => c.id), ["a"]);
  // A changed check is no longer set aside: it waits for a decision again.
  const changed = [cases[0], check("b", { title: "changed" })];
  assert.deepEqual(pendingApprovals(changed, file), ["b"]);
  assert.deepEqual(activeCases(changed, file).map((c) => c.id), ["a", "b"]);
});

test("a stuck check waits for a person's answer, and the answer is kept", () => {
  const file = join(mkdtempSync(join(tmpdir(), "stuck-")), "stuck.json");
  const c = check("store-credit");
  askStuck(file, c, ["expected payments_issue_credit 1 time(s), saw 0"], []);
  assert.equal(stuckDecision(file, c), null);
  answerStuck(file, c.id, "set_aside", "Meaza", "no correct app can pass it");
  assert.equal(stuckDecision(file, c), "set_aside");
});

test("check data that uses a field the real tool does not return is caught (G54)", () => {
  const tools = [{ name: "payments_get", description: "Paid, refunded, credited and remaining amounts of an order, in minor units", inputSchema: { properties: { order_id: {} } } }];
  const c = check("credit", { fixtures: { responses: [{ tool: "payments_get", match: { order_id: "o1" }, result: { order_id: "o1", paid: 1, refunded: 0, credited: 0, remaining: 1, can_refund: false } }] } });
  assert.deepEqual(unnamedFields(c, tools), { strict: [], loose: ["payments_get.can_refund"] });
  const withSchema = [{ ...tools[0], outputSchema: { properties: { paid: {}, remaining: {} } } }];
  assert.deepEqual(unnamedFields(c, withSchema).strict.sort(), ["payments_get.can_refund", "payments_get.credited", "payments_get.order_id", "payments_get.refunded"]);
});

test("a not-found read is not a crash; other failed calls still are (G50)", () => {
  const line = (error: string): PracticeLine => ({ request_id: "r", delivery: {} as PracticeLine["delivery"], http_status: 200, answer: { status: "handled" }, error: null, calls: [{ tool: "orders_get", args: {}, ok: false, error }] });
  assert.deepEqual(practiceProblems([line("not_found: orders_get has no record")]), []);
  assert.equal(practiceProblems([line("invalid amount")]).length, 1);
});

test("a not-found read in the app's real error format is not a crash either (G58)", () => {
  const line = (error: string): PracticeLine => ({ request_id: "r", delivery: {} as PracticeLine["delivery"], http_status: 200, answer: { status: "handled" }, error: null, calls: [{ tool: "helpdesk_search", args: {}, ok: false, error }] });
  // Exactly what practice run 3 logged (calls.jsonl, tries 1 and 2).
  assert.deepEqual(practiceProblems([line('helpdesk_search: not_found: helpdesk_search has no record for {"query":"ord-sample-1"}')]), []);
  assert.deepEqual(practiceProblems([line('helpdesk_search: "not_found: no record"')]), []);
  assert.equal(practiceProblems([line("report_change_live: unknown_tool: report_change_live")]).length, 1);
  assert.equal(practiceProblems([line("payments_refund: amount_above_remaining")]).length, 1);
});

test("an approval.decided step goes to the app's /webhook route; a ticket goes to /deliver (P62)", async () => {
  const c = check("approval", {
    steps: [
      { kind: "ticket.created", payload: { ticket_id: "t1" }, virtual_now: "2026-04-01T12:00:00Z" },
      { kind: "approval.decided", payload: { approval_id: "ap-1", decision: "approved" }, virtual_now: "2026-04-01T12:05:00Z" },
    ],
    expect: [{ tool: "payments_refund", match: {}, times: 0 }],
  });
  const seen: { path: string; body: Record<string, unknown> }[] = [];
  const app = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    seen.push({ path: req.url!, body: JSON.parse(raw) });
    res.writeHead(200, { "content-type": "application/json" });
    res.end(JSON.stringify({ status: "handled" }));
  });
  await new Promise<void>((r) => app.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(app.address() as { port: number }).port}`;
  const world = { reset: async () => {}, seed: async () => {}, actions: async () => [] };
  try {
    await runCase(c, url, world, 1);
  } finally {
    app.close();
  }
  assert.deepEqual(seen.map((s) => s.path), ["/deliver", "/webhook"]);
  assert.equal(seen[1].body.type, "approval.decided");
  assert.deepEqual(seen[1].body.data, { approval_id: "ap-1", decision: "approved" });
});

test("a repeated run of a check uses fresh ids everywhere, so an app's memory of the first run does not matter (P72)", async () => {
  const { withFreshIds } = await import("../src/checks/runner.ts");
  const c = check("approval-path", {
    fixtures: { responses: [
      { tool: "helpdesk_get_ticket", match: { ticket_id: "t-108" }, result: { ticket_id: "t-108", order_id: "ord-8", text: "Please refund 250.00" } },
      { tool: "teamchat_request_approval", match: { amount: 25000 }, result: { approval_id: "ap-250" } },
    ] },
    steps: [
      { kind: "ticket.created", payload: { ticket_id: "t-108", order_id: "ord-8" }, virtual_now: "2026-06-01T10:00:00Z" },
      { kind: "approval.decided", payload: { approval_id: "ap-250", subject: "t-108", decision: "approved" }, virtual_now: "2026-06-01T11:00:00Z" },
    ],
    expect: [{ tool: "payments_refund", match: { order_id: "ord-8", amount: 25000 }, times: 1 }],
  });
  const fresh = withFreshIds(c, "r2");
  const text = JSON.stringify(fresh);
  for (const id of ["t-108", "ord-8", "ap-250"]) {
    assert.ok(text.includes(`"${id}-r2"`), `${id} renamed`);
    assert.ok(!text.includes(`"${id}"`), `${id} left nowhere`);
  }
  // Amounts, texts and decisions are unchanged.
  assert.equal(fresh.expect[0].match.amount, 25000);
  assert.ok(text.includes("Please refund 250.00"));
  assert.ok(text.includes('"approved"'));
});
