// The Final 3 export (G52): every figure comes from the saved files, and a model switch shows up
// in RESULTS.md with its reason and the stage it happened in.

import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { exportRecords, percentile } from "../scripts/export-records.ts";
import { chain, routingLog } from "../src/llm.ts";

const line = (o: object) => JSON.stringify(o) + "\n";
const entry = (stage: string, model: string, start: string, end: string, seconds: number, outcome = "passed") => ({
  product_id: "p1", order_id: "o1", run_id: "run-1", stage, harness: "none", model,
  usage: { input_tokens: 100, output_tokens: 10 }, cost_usd: model === "none" ? 0 : null, cost_note: "free tier",
  started_at: start, ended_at: end, seconds, outcome, commit: null, note: "",
});

test("the export writes the five records from the data folder", () => {
  const data = mkdtempSync(join(tmpdir(), "export-data-"));
  const out = mkdtempSync(join(tmpdir(), "export-out-"));
  mkdirSync(join(data, "ledger"));
  mkdirSync(join(data, "conversations"));
  mkdirSync(join(data, "records"));
  writeFileSync(join(data, "ledger", "p1.jsonl"),
    line(entry("examiner", "chain", "2026-12-16T10:00:00Z", "2026-12-16T10:00:20Z", 20)) +
    line(entry("deploy", "none", "2026-12-16T10:05:00Z", "2026-12-16T10:05:01Z", 1)));
  writeFileSync(join(data, "conversations", "p1.jsonl"), line({ order_id: "o1", question: "q", answer: "a" }));
  writeFileSync(join(data, "orders.json"), JSON.stringify([
    { order_id: "o1", run_id: "run-1", kind: "new_product", product_id: "p1", received_at: "2026-12-16T10:00:00Z", state: "live", release: { version: "1.0.0" } },
    { order_id: "o2", run_id: "run-1", kind: "change", product_id: "p1", received_at: "2026-12-16T10:10:00Z", state: "failed" },
  ]));
  writeFileSync(join(data, "records", "release-p1-1.0.0.json"), JSON.stringify({ product_id: "p1", version: "1.0.0", commit: "abc", repo_url: null, order_id: "o1", run_id: "run-1", at: "2026-12-16T10:06:00Z" }));
  const d = (id: string, run: string, final: boolean, secs: number) => ({
    request_id: id, final, product_id: "p1", run_id: run, kind: "ticket.created", virtual_now: "x",
    received_at: "2026-12-16T10:07:00.000Z", answered_at: new Date(Date.parse("2026-12-16T10:07:00Z") + secs * 1000).toISOString(),
    result: { status: "handled", served_by_version: "1.0.0" },
  });
  writeFileSync(join(data, "deliveries.log.jsonl"), line(d("r1", "run-1", false, 9)) + line(d("r1", "run-1", true, 2)) + line(d("r2", "run-1", true, 4)) + line(d("r3", "other", true, 1)));
  writeFileSync(join(data, "routing.jsonl"), line({ at: "2026-12-16T10:00:10Z", list: "examiner", from: "gemini-a", to: "gemini-b", reason: "429 quota" }));

  exportRecords({ data, out, runs: ["run-1"], now: new Date("2026-12-16T12:00:00Z") });

  assert.equal(readFileSync(join(out, "ledger", "p1.jsonl"), "utf8").trim().split("\n").length, 2);
  assert.ok(readFileSync(join(out, "conversations", "p1.jsonl"), "utf8").includes('"question":"q"'));
  // Only the final answer of each request id, only the chosen run.
  const delivered = readFileSync(join(out, "deliveries", "run-1.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));
  assert.deepEqual(delivered.map((x) => x.request_id), ["r1", "r2"]);
  assert.equal(delivered[0].served_by_version, "1.0.0");
  assert.match(readFileSync(join(out, "RELEASES.md"), "utf8"), /\| p1 \| 1\.0\.0 \| `abc` \| 2026-12-16T10:06:00Z \| run-1 \|/);
  const results = readFileSync(join(out, "RESULTS.md"), "utf8");
  assert.match(results, /\| examiner \| 1 \| 1 \| 20 \| 20 \| 100 \| 10 \| not priced \(free tier\) \|/);
  assert.match(results, /\| deploy \| 1 \| 1 \| 1 \| 1 \| 100 \| 10 \| no model used \|/);
  assert.match(results, /\| o1 \| new_product \| 1\.0\.0 \| run-1 \| 6 \|/); // 10:00 to 10:06
  assert.match(results, /- o2 \(change\): ended "failed"/);
  assert.match(results, /\| run-1 \| 2 \| 2 \| 0 \| 0 \| 1\.0\.0 \| 2 \| 4 \| 4 \|/);
  assert.match(results, /\| 2026-12-16T10:00:10Z \| examiner \| gemini-a \| gemini-b \| 429 quota \| examiner passed in 20 s/);
});

test("a chain records each move to the next model, with the reason", async () => {
  const dir = mkdtempSync(join(tmpdir(), "routing-"));
  routingLog.file = join(dir, "routing.jsonl");
  try {
    const busy = async () => { throw new Error("429 RESOURCE_EXHAUSTED"); };
    const ok = async () => ({ text: "fine", usage: { input_tokens: 1, output_tokens: 1 } });
    const c = chain([{ name: "first", chat: busy }, { name: "second", chat: ok }], "examiner");
    assert.equal((await c([{ role: "user", content: "hi" }])).text, "fine");
    const moves = readFileSync(routingLog.file, "utf8").trim().split("\n").map((l) => JSON.parse(l));
    assert.equal(moves.length, 1);
    assert.deepEqual([moves[0].list, moves[0].from, moves[0].to], ["examiner", "first", "second"]);
    assert.match(moves[0].reason, /429/);
  } finally {
    routingLog.file = null;
  }
});

test("percentile uses the nearest rank", () => {
  assert.equal(percentile([4, 1, 3, 2], 0.5), 2);
  assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 0.95), 10);
  assert.ok(Number.isNaN(percentile([], 0.5)));
});
