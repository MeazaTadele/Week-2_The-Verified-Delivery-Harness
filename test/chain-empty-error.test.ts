// G103: a chain whose every key was refused earlier must throw a real error, not undefined.
import { test } from "node:test";
import assert from "node:assert/strict";
import { chain } from "../src/llm.ts";

test("a chain with every key refused throws an Error with a message", async () => {
  const refused = async () => { throw new Error("m: HTTP 401 key refused"); };
  const c = chain([{ name: "a", chat: refused as never }, { name: "b", chat: refused as never }], "test");
  await assert.rejects(() => c([{ role: "user", content: "x" }] as never, {} as never)); // first call: keys refused
  await assert.rejects(() => c([{ role: "user", content: "x" }] as never, {} as never), (e: unknown) => e instanceof Error && /no model left/.test(e.message));
});
