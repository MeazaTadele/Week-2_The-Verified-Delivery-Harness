// G99: the real payments_get_order answer, as the Halden run 3 debrief recorded it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { withFlatCopy } from "../templates/app/world.ts";

const real = { order: { customer: "cust-102", delivered_on: "2026-11-28", id: "HO-102",
  lines: { L1: { line_id: "L1", paid: 42000, remaining: 42000, final_sale: false } } } };

test("a wrapped order also gives its fields at the top, with lines as a list", () => {
  const a = withFlatCopy(structuredClone(real)) as any;
  assert.equal(a.delivered_on, "2026-11-28");
  assert.equal(a.order_id, "HO-102");
  assert.deepEqual(a.lines, [{ line_id: "L1", paid: 42000, remaining: 42000, final_sale: false }]);
  assert.deepEqual(a.order, real.order); // the original shape is kept unchanged
  assert.equal(a.order.lines.L1.remaining, 42000);
});

test("answers that are not one wrapped object are left alone", () => {
  const ticket = { text: "x", ticket: { id: "TK-1" }, notes: 0 };
  assert.deepEqual(withFlatCopy(ticket), ticket);
  const pages = { pages: [{ id: "returns" }] };
  assert.deepEqual(withFlatCopy(pages), pages);
  const flat = { order_id: "O-1", lines: [{ line_id: "l1", paid: 1000 }] };
  assert.deepEqual(withFlatCopy(flat), flat);
  assert.equal(withFlatCopy("text"), "text");
});

test("the policy page also gives its text at the top", () => {
  const a = withFlatCopy({ page: { text: "R1 Return window." } }) as any;
  assert.equal(a.text, "R1 Return window.");
  assert.equal(a.page.text, "R1 Return window.");
});

test("a map whose keys are not the records' ids stays a map", () => {
  const a = withFlatCopy({ order: { totals: { tax: { amount: 5 } } } }) as any;
  assert.deepEqual(a.totals, { tax: { amount: 5 } });
});
