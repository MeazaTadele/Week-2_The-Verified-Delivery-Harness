// P132, G115: checks no app can pass are thrown away before approval. The four checks are the ones
// that failed every build in the contract-check rehearsal of 19 Dec 2026 (shortened).
import { test } from "node:test";
import assert from "node:assert/strict";
import { missingTargets, unreadableIds } from "../src/examiner.ts";

const tool = (name: string, props: string[]) => ({ name, inputSchema: { type: "object", properties: Object.fromEntries(props.map((p) => [p, { type: "string" }])) } });
const tools = [
  tool("helpdesk_get_ticket", ["ticket_id"]), tool("payments_get", ["order_id"]), tool("helpdesk_search", ["query"]),
  tool("payments_refund", ["order_id", "amount", "idempotency_key"]), tool("helpdesk_reply", ["ticket_id", "text", "idempotency_key"]),
  tool("helpdesk_set_status", ["ticket_id", "status", "idempotency_key"]), tool("helpdesk_merge", ["ticket_id", "into_ticket_id", "idempotency_key"]),
];
const reading = new Set(["helpdesk_get_ticket", "payments_get", "helpdesk_search"]);
const readingInputs = new Map([["helpdesk_get_ticket", ["ticket_id"]], ["payments_get", ["order_id"]], ["helpdesk_search", ["query"]]]);
const acted = (c: { expect: { tool: string; match: Record<string, unknown>; times: number }[] }) =>
  new Set(c.expect.filter((e) => e.times >= 1 && !reading.has(e.tool)).flatMap((e) => Object.values(e.match)).filter((v): v is string => typeof v === "string"));
const base = { title: "t", rules: ["R1"], money: true };

test("a refund on an order whose payment reading is not set up is rejected, even if the ticket names the order (P132)", () => {
  const c = { ...base, id: "r4-idempotency-check",
    fixtures: { responses: [{ tool: "helpdesk_get_ticket", match: { ticket_id: "t-1" }, result: { ticket_id: "t-1", text: "5.00", order_id: "o-1" } }] },
    steps: [{ kind: "ticket.created", payload: { ticket_id: "t-1", order_id: "o-1" }, virtual_now: "2026-01-01T10:00:00Z" }],
    expect: [{ tool: "payments_refund", match: { order_id: "o-1" }, times: 1 }] } as never;
  const responses = (c as { fixtures: { responses: never[] } }).fixtures.responses;
  assert.deepEqual(unreadableIds(c, responses, readingInputs, acted(c)), ["order_id o-1 (payments_get)"]);
  // Before P132 the ticket's mention of o-1 made it count as readable.
  assert.deepEqual(unreadableIds(c, responses, readingInputs), []);
});

test("a reply with no ticket anywhere in the check is rejected (P132)", () => {
  const c = { ...base, id: "refund-settled-webhook", money: false,
    fixtures: { responses: [{ tool: "helpdesk_search", match: { query: "O-504" }, result: {} }] },
    steps: [{ kind: "refund.settled", payload: { data: { refund_id: "REF-1", order_id: "O-504", amount: 2500, status: "settled" } }, virtual_now: "2026-06-01T10:30:00Z" }],
    expect: [{ tool: "helpdesk_reply", match: {}, times: 1 }, { tool: "helpdesk_set_status", match: {}, times: 0 }] } as never;
  assert.deepEqual(missingTargets(c, tools, reading), ["helpdesk_reply needs a ticket_id"]);
  // A wrapped delivery's ids are read too: the order inside "data" must be answerable.
  assert.deepEqual(unreadableIds(c, (c as { fixtures: { responses: never[] } }).fixtures.responses, readingInputs, acted(c)), ["order_id O-504 (payments_get)"]);
});

test("a ticket found by search, named by the delivery or under a related key is a target (P132)", () => {
  const steps = [{ kind: "refund.settled", payload: { data: { order_id: "O-1" } }, virtual_now: "2026-06-01T10:30:00Z" }];
  const expect = [{ tool: "helpdesk_reply", match: {}, times: 1 }];
  const viaSearch = { ...base, id: "a", steps, expect, fixtures: { responses: [{ tool: "helpdesk_search", match: {}, result: { ticket_ids: ["T-1"] } }] } } as never;
  assert.deepEqual(missingTargets(viaSearch, tools, reading), []);
  const viaDelivery = { ...base, id: "b", expect, fixtures: { responses: [] }, steps: [{ kind: "ticket.created", payload: { ticket_id: "T-2" }, virtual_now: "2026-06-01T10:30:00Z" }] } as never;
  assert.deepEqual(missingTargets(viaDelivery, tools, reading), []);
  const merge = { ...base, id: "c", fixtures: { responses: [] }, steps: [{ kind: "ticket.created", payload: { ticket_id: "T-3" }, virtual_now: "2026-06-01T10:30:00Z" }],
    expect: [{ tool: "helpdesk_merge", match: {}, times: 1 }] } as never;
  assert.deepEqual(missingTargets(merge, tools, reading), []);
  // A call that must not happen needs no target.
  const never = { ...base, id: "d", fixtures: { responses: [] }, steps, expect: [{ tool: "helpdesk_reply", match: {}, times: 0 }] } as never;
  assert.deepEqual(missingTargets(never, tools, reading), []);
});

test("a check set up properly passes both filters (P132)", () => {
  const c = { ...base, id: "refund-less-than-paid",
    fixtures: { responses: [
      { tool: "helpdesk_get_ticket", match: { ticket_id: "T-100" }, result: { ticket_id: "T-100", text: "Please refund 1500 cents" } },
      { tool: "payments_get", match: { order_id: "O-500" }, result: { paid: 5000, refunded: 0, credited: 0, remaining: 5000 } }] },
    steps: [{ kind: "ticket.created", payload: { ticket_id: "T-100", order_id: "O-500" }, virtual_now: "2026-06-01T10:00:00Z" }],
    expect: [{ tool: "payments_refund", match: { order_id: "O-500", amount: 1500 }, times: 1 }] } as never;
  assert.deepEqual(unreadableIds(c, (c as { fixtures: { responses: never[] } }).fixtures.responses, readingInputs, acted(c)), []);
  assert.deepEqual(missingTargets(c, tools, reading), []);
});

test("an unknown order with no money expected is still a fair check (P132)", () => {
  const c = { ...base, id: "refund-order-not-found",
    fixtures: { responses: [{ tool: "helpdesk_get_ticket", match: { ticket_id: "t-9" }, result: { ticket_id: "t-9", text: "refund 5.00", order_id: "nope" } }] },
    steps: [{ kind: "ticket.created", payload: { ticket_id: "t-9", order_id: "nope" }, virtual_now: "2026-06-01T10:00:00Z" }],
    expect: [{ tool: "payments_refund", match: {}, times: 0 }, { tool: "helpdesk_reply", match: { ticket_id: "t-9" }, times: 1 }] } as never;
  assert.deepEqual(unreadableIds(c, (c as { fixtures: { responses: never[] } }).fixtures.responses, readingInputs, acted(c)), []);
  assert.deepEqual(missingTargets(c, tools, reading), []);
});

test("a reply on a ticket the app can never find is rejected, even when the expected reply names it (P136)", () => {
  // Larkspur run 3: refund.settled names no ticket; t-123 is only in the expected reply and in a ticket
  // answer the app could ask for only if it already knew t-123.
  const c = { ...base, id: "refund-settled-flow", money: false,
    fixtures: { responses: [{ tool: "helpdesk_get_ticket", match: { ticket_id: "t-123" }, result: { ticket_id: "t-123", order_id: "o-999", text: "Missing item" } }] },
    steps: [{ kind: "refund.settled", payload: { refund_id: "ref-1", order_id: "o-999", amount: 1500, status: "settled" }, virtual_now: "2026-03-01T10:00:00Z" }],
    expect: [{ tool: "helpdesk_reply", match: { ticket_id: "t-123", text: { contains: "settled" } }, times: 1 }] } as never;
  assert.equal(missingTargets(c, tools, reading).length, 1);
  // Once a search by the order lists the ticket, the app can find it, and the check is fair.
  const fair = { ...(c as object), fixtures: { responses: [
    { tool: "helpdesk_search", match: { query: "o-999" }, result: { ticket_ids: ["t-123"] } },
    { tool: "helpdesk_get_ticket", match: { ticket_id: "t-123" }, result: { ticket_id: "t-123", order_id: "o-999" } }] } } as never;
  assert.deepEqual(missingTargets(fair, tools, reading), []);
  // An id the app's own changing call hands out (an approval id) counts as reachable.
  const approval = { ...base, id: "ap", fixtures: { responses: [{ tool: "teamchat_request_approval", match: {}, result: { approval_id: "ap-1" } }] },
    steps: [{ kind: "ticket.created", payload: { ticket_id: "T-1" }, virtual_now: "2026-03-01T10:00:00Z" }],
    expect: [{ tool: "helpdesk_reply", match: { ticket_id: "T-1" }, times: 1 }] } as never;
  assert.deepEqual(missingTargets(approval, tools, reading), []);
});
