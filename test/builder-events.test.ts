// P106: a cut-off answer ("length") must show as an error, not as a quiet build that wrote nothing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readPiEvents } from "../src/builder.ts";

const end = (stopReason: string, output: number) =>
  JSON.stringify({ type: "message_end", message: { role: "assistant", stopReason, usage: { output } } });

test("an answer cut off at the output limit is reported, and is not 'busy'", () => {
  const read = readPiEvents([end("toolUse", 100), end("length", 16384)].join("\n"));
  assert.match(read.error ?? "", /cut off at the output limit after 16384 tokens/);
  assert.equal(read.unavailable, false); // the same model is not skipped as busy
});

test("a normal finish is not an error", () => {
  assert.equal(readPiEvents(end("stop", 500)).error, null);
});
