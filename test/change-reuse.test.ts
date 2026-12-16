// A change order reuses the checks of rules whose text did not change (G49, P66): the examiner
// writes checks only for new or changed rules, and Meaza's approvals of the reused checks still hold.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { reusableChecks } from "../src/pipeline.ts";
import { approve, pendingApprovals } from "../src/check-review.ts";
import { CheckCase } from "../src/checks/case.ts";
import type { Mold } from "../src/mold.ts";

const rule = (id: string, text: string) => ({ id, text, source: { kind: "default" as const } });
const mold = (version: number, rules: ReturnType<typeof rule>[]) => ({
  product_id: "p1", version, client_name: "Test", purpose: "x", rules, decisions: [], success: [], delivery_kinds: [],
}) as unknown as Mold;
const check = (id: string, rules: string[], money = true) => CheckCase.parse({
  id, title: id, rules, money, fixtures: {},
  steps: [{ kind: "ticket.created", payload: { ticket_id: "t1" }, virtual_now: "2026-04-01T12:00:00Z" }],
  expect: [{ tool: "payments_refund", match: {}, times: 1 }],
});

test("only checks of unchanged rules are reused, on the side they were on; changed rules are the focus", () => {
  const data = mkdtempSync(join(tmpdir(), "reuse-"));
  const dir = join(data, "checks", "p1", "mold-v1");
  mkdirSync(join(dir, "cases"), { recursive: true });
  const cases = [check("limit", ["R1"]), check("window", ["R2"]), check("both", ["R1", "R2"]), check("sample-ish", ["R1"], false)];
  for (const c of cases) writeFileSync(join(dir, "cases", `${c.id}.json`), JSON.stringify(c));
  writeFileSync(join(dir, "split.json"), JSON.stringify({ visible: ["sample-ish"], hidden: ["limit", "window", "both"] }));

  const before = mold(1, [rule("R1", "Refunds up to $200 are paid at once."), rule("R2", "Within 14 days.")]);
  const after = mold(2, [rule("R1", "Refunds up to $200 are paid at once."), rule("R2", "Within 21 days."), rule("R3", "New rule.")]);
  const reused = reusableChecks({ dataDir: data }, "p1", before, after)!;
  assert.deepEqual(reused.hidden.map((c) => c.id), ["limit"]);
  assert.deepEqual(reused.visible.map((c) => c.id), ["sample-ish"]);
  assert.deepEqual(reused.focus, ["R2", "R3"]);

  // An approval given for the first version still holds for the reused check (same text).
  const approvals = join(data, "checks", "p1", "approvals.json");
  approve(cases, ["limit"], "Meaza", approvals);
  assert.deepEqual(pendingApprovals(reused.hidden, approvals), []);
});

test("with no previous checks on disk, nothing is reused and every check is written again", () => {
  const data = mkdtempSync(join(tmpdir(), "reuse-none-"));
  assert.equal(reusableChecks({ dataDir: data }, "p1", mold(1, []), mold(2, [])), null);
});
