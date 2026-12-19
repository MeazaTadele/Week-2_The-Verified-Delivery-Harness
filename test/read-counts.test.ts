// P127 (G114): a check may not count calls to a reading tool.
import { test } from "node:test";
import assert from "node:assert/strict";
import { dropReadCounts } from "../src/examiner.ts";
import type { CheckCase } from "../src/checks/case.ts";

const base = (expect: CheckCase["expect"]) => ({ id: "c", title: "t", rules: ["R1"], money: false, fixtures: {}, steps: [], expect }) as unknown as CheckCase;
const reading = new Set(["teamchat_get_approval", "helpdesk_get_ticket"]);

test("a check that only counts a read is rejected (Larkspur run 2)", () => {
  const adjusted: { id: string; note: string }[] = [];
  const c = base([{ tool: "teamchat_get_approval", match: { approval_id: "ap-1" }, times: 1 }]);
  assert.equal(dropReadCounts(c, reading, adjusted), false);
  assert.match(adjusted[0].note, /teamchat_get_approval/);
});

test("reads are removed and the changing calls stay", () => {
  const adjusted: { id: string; note: string }[] = [];
  const c = base([{ tool: "helpdesk_get_ticket", match: {}, times: 1 }, { tool: "payments_refund", match: { amount: 500 }, times: 0 }]);
  assert.equal(dropReadCounts(c, reading, adjusted), true);
  assert.deepEqual(c.expect.map((e) => e.tool), ["payments_refund"]);
});

test("a check without reads is left alone", () => {
  const adjusted: { id: string; note: string }[] = [];
  const c = base([{ tool: "payments_refund", match: {}, times: 1 }]);
  assert.equal(dropReadCounts(c, reading, adjusted), true);
  assert.equal(adjusted.length, 0);
});
