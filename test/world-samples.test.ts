// P108: the examiner gets real answers of list tools and the pages they name; a check may not fake them as empty.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readWorldSamples, idsIn, isEmptyAnswer, toolsWithContent } from "../src/world-samples.ts";

const tools = [
  { name: "policy_list", inputSchema: { type: "object", properties: {} } },
  { name: "policy_read", inputSchema: { type: "object", properties: { page_id: { type: "string" } }, required: ["page_id"] } },
  { name: "helpdesk_search", inputSchema: { type: "object", properties: { query: { type: "string" } } } },
  { name: "payments_refund", inputSchema: { type: "object", properties: { order_id: {}, idempotency_key: {} }, required: ["order_id", "idempotency_key"] } },
];

test("reads list tools, then the pages they name, and never a changing tool", async () => {
  const calls: string[] = [];
  const world = {
    call: async (tool: string, args: Record<string, unknown> = {}) => {
      calls.push(`${tool} ${JSON.stringify(args)}`);
      if (tool === "policy_list") return { pages: [{ page_id: "returns", title: "Returns" }, { page_id: "holiday" }] };
      if (tool === "policy_read" && args.page_id === "holiday") throw new Error("not found");
      return { text: `R1 ... page ${args.page_id}` };
    },
  };
  const samples = await readWorldSamples(world, tools);
  assert.deepEqual(calls, ['policy_list {}', 'policy_read {"page_id":"returns"}', 'policy_read {"page_id":"holiday"}']);
  assert.equal(samples.length, 2); // the failed read is skipped, not fatal
  assert.deepEqual([...toolsWithContent(samples)].sort(), ["policy_list", "policy_read"]);
});

test("ids and empty answers", () => {
  assert.deepEqual([...idsIn({ pages: [{ page_id: "a" }, { page_id: "a" }, { page_id: 2 }] })], [["page_id", ["a", "2"]]]);
  for (const v of [{}, [], "", null, undefined]) assert.equal(isEmptyAnswer(v), true);
  assert.equal(isEmptyAnswer({ text: "x" }), false);
});

test("pages listed with a plain \"id\" are read with the family's reading tool (graded attempt 2)", async () => {
  const calls: string[] = [];
  const world = {
    call: async (tool: string, args: Record<string, unknown> = {}) => {
      calls.push(`${tool} ${JSON.stringify(args)}`);
      if (tool === "policy_list") return { pages: [{ id: "returns-v1", title: "Returns" }] };
      return { text: "R1 ..." };
    },
  };
  await readWorldSamples(world, tools);
  assert.deepEqual(calls, ['policy_list {}', 'policy_read {"page_id":"returns-v1"}']);
});
