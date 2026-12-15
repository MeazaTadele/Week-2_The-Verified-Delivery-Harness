import { test } from "node:test";
import assert from "node:assert/strict";

import { splitVisible } from "../src/examiner.ts";

test("the visible practice samples leave every rule a hidden check, and never include money checks", () => {
  const mk = (id: string, rules: string[], money: boolean) => ({ id, title: id, rules, money, fixtures: {}, steps: [{ kind: "k", payload: {}, virtual_now: "t" }], expect: [{ tool: "t", match: {}, times: 1 }] });
  const cases = [mk("a", ["R1"], false), mk("b", ["R1"], false), mk("c", ["R2"], false), mk("d", ["R3"], true), mk("e", ["R3"], false), mk("f", ["R4"], true), mk("g", ["R1", "R2"], false), mk("h", ["R2"], false), mk("i", ["R5"], false), mk("j", ["R1"], true)];
  const { visible, hidden } = splitVisible(cases);
  assert.ok(visible.length >= 1);
  assert.ok(visible.every((c) => !c.money));
  for (const rule of ["R1", "R2", "R3", "R4", "R5"]) assert.ok(hidden.some((c) => c.rules.includes(rule)), `rule ${rule} has a hidden check`);
  assert.equal(visible.length + hidden.length, cases.length);
});
