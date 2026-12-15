import { test } from "node:test";
import assert from "node:assert/strict";

import { splitVisible, isMoneyCheck } from "../src/examiner.ts";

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
