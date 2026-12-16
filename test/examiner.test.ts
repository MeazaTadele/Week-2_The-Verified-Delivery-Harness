import { test } from "node:test";
import assert from "node:assert/strict";

import { splitVisible, isMoneyCheck, unreadableIds, stripUnstated } from "../src/examiner.ts";

test("the visible practice samples leave every rule a hidden check, and never include money checks", () => {
  const mk = (id: string, rules: string[], money: boolean) => ({ id, title: id, rules, money, fixtures: {}, steps: [{ kind: "k", payload: {}, virtual_now: "t" }], expect: [{ tool: "t", match: {}, times: 1 }] });
  const cases = [mk("a", ["R1"], false), mk("b", ["R1"], false), mk("c", ["R2"], false), mk("d", ["R3"], true), mk("e", ["R3"], false), mk("f", ["R4"], true), mk("g", ["R1", "R2"], false), mk("h", ["R2"], false), mk("i", ["R5"], false), mk("j", ["R1"], true)];
  const { visible, hidden } = splitVisible(cases);
  assert.ok(visible.length >= 1);
  assert.ok(visible.every((c) => !c.money));
  for (const rule of ["R1", "R2", "R3", "R4", "R5"]) assert.ok(hidden.some((c) => c.rules.includes(rule)), `rule ${rule} has a hidden check`);
  assert.equal(visible.length + hidden.length, cases.length);
});

test("a check that expects a refund or an approval is money, whatever the examiner said (P37)", () => {
  const base = { id: "x", title: "t", rules: ["R1"], money: false, fixtures: {}, steps: [] };
  assert.equal(isMoneyCheck({ ...base, expect: [{ tool: "chat_request_approval", match: {}, times: 1 }] } as never), true);
  assert.equal(isMoneyCheck({ ...base, expect: [{ tool: "payments_refund", match: {}, times: 0 }] } as never), true);
  assert.equal(isMoneyCheck({ ...base, expect: [{ tool: "helpdesk_reply", match: { amount: 5 }, times: 1 }] } as never), true);
  assert.equal(isMoneyCheck({ ...base, expect: [{ tool: "helpdesk_reply", match: { body: { contains: "R9" } }, times: 1 }] } as never), false);
});

test("an id the check's own data hands out is not missing (P69: the approval path)", () => {
  const c = { id: "x", title: "t", rules: ["R5"], money: true, fixtures: {}, expect: [],
    steps: [{ kind: "approval.decided", payload: { approval_id: "ap-99", decision: "approved" }, virtual_now: "2026-01-01T00:00:00Z" }] } as never;
  const inputs = new Map([["teamchat_get_approval", ["approval_id"]]]);
  assert.deepEqual(unreadableIds(c, [{ tool: "teamchat_request_approval", match: {}, result: { approval_id: "ap-99" } }], inputs), []);
  assert.equal(unreadableIds(c, [{ tool: "teamchat_request_approval", match: {}, result: { approval_id: "ap-1" } }], inputs).length, 1);
});

test("a delivery's ids must be answerable by the world's reading tools (P43)", () => {
  const c = { id: "x", title: "t", rules: ["R1"], money: true, fixtures: {}, expect: [],
    steps: [{ kind: "ticket.created", payload: { ticket_id: "T1", order_id: "O1" }, virtual_now: "2026-01-01T00:00:00Z" }] } as never;
  const inputs = new Map([["helpdesk_get_ticket", ["ticket_id"]], ["payments_get_order", ["order_id"]]]);
  // Only the order is answered: the ticket the delivery names is not.
  assert.deepEqual(unreadableIds(c, [{ tool: "payments_get_order", match: { order_id: "O1" } }], inputs), ["ticket_id T1 (helpdesk_get_ticket)"]);
  // A response with an empty match answers every call of its tool.
  assert.deepEqual(unreadableIds(c, [{ tool: "payments_get_order", match: {} }, { tool: "helpdesk_get_ticket", match: { ticket_id: "T1" } }], inputs), []);
  // A response for another ticket does not count.
  assert.equal(unreadableIds(c, [{ tool: "payments_get_order" }, { tool: "helpdesk_get_ticket", match: { ticket_id: "T9" } }], inputs).length, 1);
});

test("a check may demand only text and names the mold states (P44)", () => {
  const c = { id: "x", title: "t", rules: ["R1"], money: true, fixtures: { responses: [{ tool: "get", result: { ticket_id: "T-1" } }] },
    steps: [{ kind: "ticket.created", payload: { ticket_id: "T-1" }, virtual_now: "2026-01-01T00:00:00Z" }],
    expect: [
      { tool: "helpdesk_reply", match: { ticket_id: "T-1", body: { contains: "refund processed" } }, times: 1 },
      { tool: "teamchat_request_approval", match: { channel: "finance", amount: 412 }, times: 1 },
      { tool: "helpdesk_reply", match: { body: { contains: "R1" } }, times: 1 },
    ] } as never;
  const notes: { id: string; note: string }[] = [];
  stripUnstated(c, JSON.stringify([{ id: "R1", text: "Approvals go to refund-approvals" }]).toLowerCase(), notes);
  const expect = (c as { expect: { match: object }[] }).expect;
  assert.deepEqual(expect[0].match, { ticket_id: "T-1" }); // the id from the check's own data stays
  assert.deepEqual(expect[1].match, { amount: 412 }); // numbers stay; the unstated channel goes
  // A rule id in a reply goes too: this mold never says replies name the rule (C11, cause B).
  assert.deepEqual(expect[2].match, {});
  assert.equal(notes.length, 3);
});
