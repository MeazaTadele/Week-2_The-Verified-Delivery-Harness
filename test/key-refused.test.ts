// P57: a model whose key the provider refuses (401/403) is skipped, and the next model answers.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chain, KEY_REFUSED } from "../src/llm.ts";

test("a refused key moves the chain to the next model, and that model is not asked again", async () => {
  let refusedCalls = 0;
  const c = chain([
    { name: "bad-key", chat: async () => { refusedCalls++; throw new Error('HTTP 403: {"status":403,"title":"Forbidden","detail":"Authorization failed"}'); } },
    { name: "good", chat: async () => ({ text: "ok", usage: { input_tokens: 1, output_tokens: 1 } }) as never },
  ]);
  assert.equal(((await c([{ role: "user", content: "hi" }] as never)) as { text: string }).text, "ok");
  assert.equal(c.lastModel(), "good");
  await c([{ role: "user", content: "again" }] as never);
  assert.equal(refusedCalls, 1, "the refused model is skipped for the rest of the run");
});

test("key refusals are recognised; other errors are not mistaken for them", () => {
  for (const m of ["403 Forbidden", "HTTP 401 Unauthorized", "API key not valid. Please pass a valid API key.", "PERMISSION_DENIED"]) assert.match(m, KEY_REFUSED);
  for (const m of ["429 Too Many Requests", "503 high demand", "product.ts does not export a function handle"]) assert.doesNotMatch(m, KEY_REFUSED);
});
