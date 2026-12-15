// Reading a model's JSON reply (P47).
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseJsonReply } from "../src/llm.ts";

test("the first complete JSON object is read, whatever comes around it", () => {
  assert.deepEqual(parseJsonReply('```json\n{"a":"x } \\" {","b":{"c":1}}\n``` then {"d":2}'), { a: 'x } " {', b: { c: 1 } });
});

test("a reply cut off before its JSON ends is reported as such", () => {
  assert.throws(() => parseJsonReply('{"a":1'), /cut off/);
  assert.throws(() => parseJsonReply("no json here"), /no JSON object/);
});
