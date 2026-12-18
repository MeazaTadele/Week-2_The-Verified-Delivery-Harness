// G106: the live world wraps every answer the app gets in an envelope (Larkspur run 1, calls.jsonl).
import { test } from "node:test";
import assert from "node:assert/strict";
import { withFlatCopy, withoutEnvelope, WorldError } from "../templates/app/world.ts";

// Exactly what the app received for ticket LK-1 in Larkspur run 1.
const lk1 = {
  ok: true,
  data: {
    status: "ok", replayed: false, tool: "helpdesk_get_ticket",
    response: {
      merged_into: "", replies: 0,
      text: "One meal (the chicken tagine) was missing from my box LKO-1. 12.50 please.",
      ticket: { id: "LK-1", customer: "cust-lko-1", order_id: "LKO-1", channel: "email", kind: "message", text: "One meal (the chicken tagine) was missing from my box LKO-1. 12.50 please.", status: "open" },
      ticket_id: "LK-1",
    },
  },
  error: null, grade: null,
};

test("the envelope is taken off, so the customer's text is at the top", () => {
  const a = withFlatCopy(withoutEnvelope("helpdesk_get_ticket", structuredClone(lk1))) as any;
  assert.equal(a.text, "One meal (the chicken tagine) was missing from my box LKO-1. 12.50 please.");
  assert.equal(a.ticket.order_id, "LKO-1");
});

test("a wrapped order is unwrapped and then flattened", () => {
  const wrapped = { ok: true, data: { status: "ok", replayed: false, tool: "orders_get", response: { order: { id: "LKO-1", lines: [{ item: "chicken tagine", price: "12.50", qty: 1 }] } } }, error: null, grade: null };
  const a = withFlatCopy(withoutEnvelope("orders_get", wrapped)) as any;
  assert.equal(a.order_id, "LKO-1");
  assert.equal(a.lines[0].price, "12.50");
});

test("an envelope that reports a failure is an error, never a success", () => {
  assert.throws(() => withoutEnvelope("payments_refund", { ok: false, data: null, error: { code: "over_remaining" }, grade: null }), WorldError);
  assert.throws(() => withoutEnvelope("payments_refund", { ok: true, data: { status: "error", response: null }, error: null }), WorldError);
  const busy = (() => { try { withoutEnvelope("payments_refund", { ok: false, data: null, error: "503 unavailable" }); } catch (e) { return e as WorldError; } })();
  assert.equal(busy?.transient, true);
});

test("answers without an envelope are left alone", () => {
  const plain = { text: "x", ticket: { id: "T-1" } };
  assert.deepEqual(withoutEnvelope("helpdesk_get_ticket", plain), plain);
  const okOnly = { ok: true, reply_no: 1 };
  assert.deepEqual(withoutEnvelope("helpdesk_reply", okOnly), okOnly);
  assert.equal(withoutEnvelope("x", "text"), "text");
});
