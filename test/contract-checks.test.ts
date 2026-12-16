// P97 (G80): the harness's own checks for the scheduled jobs the Factory contract names.
import { test } from "node:test";
import assert from "node:assert/strict";
import { contractChecks } from "../src/contract-checks.ts";
import { CheckCase } from "../src/checks/case.ts";
import { ensureContractKinds, type Mold } from "../src/mold.ts";

const mold = (): Mold => ({
  product_id: "p", version: 1, client_name: "c", purpose: "refunds",
  rules: [{ id: "R1", text: "Refund what the ticket asks.", source: { kind: "request" } }],
  decisions: [], success: [], services: [],
  delivery_kinds: [{ kind: "ticket.created", meaning: "a ticket" }],
  open_questions: [], changes: [],
});

test("every scheduled kind gets a valid check: answered handled, no money moved", () => {
  const m = mold();
  ensureContractKinds(m);
  const checks = contractChecks(m);
  const kinds = checks.map((c) => c.steps[0].kind).sort();
  assert.deepEqual(kinds, ["schedule.daily_summary", "schedule.packing_report", "schedule.weekly_report"]);
  for (const c of checks) {
    assert.ok(CheckCase.safeParse(c).success, c.id);
    assert.equal(c.money, false);
    assert.equal(c.steps[0].expect_status, "handled");
    assert.deepEqual(c.expect.map((e) => [e.tool, e.times]), [["payments_refund", 0], ["payments_issue_credit", 0]]);
    // It names the rule that covers the kind (the default rule ensureContractKinds added).
    const rule = m.rules.find((r) => r.id === c.rules[0])!;
    assert.ok(rule.text.includes(c.steps[0].kind), `${c.id} cites ${rule.id}`);
  }
  assert.equal(checks.find((c) => c.steps[0].kind === "schedule.daily_summary")!.id, "contract-daily-summary-is-handled");
});

test("a mold with no scheduled kinds gets no contract checks", () => {
  assert.deepEqual(contractChecks(mold()), []);
});
