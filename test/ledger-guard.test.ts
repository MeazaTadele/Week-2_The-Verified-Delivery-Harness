import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Ledger, costOf } from "../src/ledger.ts";
import { Guard, StopWork } from "../src/guard.ts";

const prices = { "example-model": { input: 1, output: 2, cached_input: 0.5 } }; // made-up prices for the test

test("cost = tokens × price, with cached input at the cached price", () => {
  const usage = { input_tokens: 1_000_000, output_tokens: 500_000, cached_input_tokens: 400_000 };
  // 600k uncached × $1/M + 400k cached × $0.5/M + 500k output × $2/M = 0.6 + 0.2 + 1.0
  assert.equal(costOf("example-model", usage, prices).cost, 1.8);
  assert.equal(costOf("unknown-model", usage, prices).cost, null);
  assert.equal(costOf("none", usage, prices).cost, 0);
});

test("every stage run writes one ledger line, also when it fails", async () => {
  const ledger = new Ledger(mkdtempSync(join(tmpdir(), "ledger-")), prices);
  const info = { product_id: "p1", order_id: "o1", run_id: "r1", harness: "none", model: "example-model" };

  const value = await ledger.stage({ ...info, stage: "plan" }, async () => ({
    value: 42,
    usage: { input_tokens: 1000, output_tokens: 100 },
    commit: "abc123",
  }));
  assert.equal(value, 42);
  await assert.rejects(ledger.stage({ ...info, stage: "implement" }, async () => Promise.reject(new Error("agent crashed"))));

  const lines = ledger.read("p1");
  assert.equal(lines.length, 2);
  assert.deepEqual(
    lines.map((l) => [l.stage, l.outcome, l.commit]),
    [
      ["plan", "passed", "abc123"],
      ["implement", "error", null],
    ],
  );
  assert.equal(lines[1].note, "agent crashed");
  assert.ok(lines[0].seconds >= 0);
});

test("the budget stops work once it is used up", () => {
  const guard = new Guard(1.0, mkdtempSync(join(tmpdir(), "guard-")));
  guard.charge("r1", 0.6);
  guard.mayContinue("r1");
  guard.charge("r1", 0.4);
  assert.throws(() => guard.mayContinue("r1"), StopWork);
  guard.mayContinue("r2"); // another run has its own budget
});

test("the kill switch stops all work, by call or by a KILL file", () => {
  const dir = mkdtempSync(join(tmpdir(), "guard-"));
  const byFile = new Guard(10, dir);
  byFile.mayContinue("r1");
  writeFileSync(join(dir, "KILL"), "");
  assert.throws(() => byFile.mayContinue("r1"), StopWork);

  const byCall = new Guard(10, mkdtempSync(join(tmpdir(), "guard-")));
  byCall.kill();
  assert.throws(() => byCall.mayContinue("r1"), StopWork);
});
