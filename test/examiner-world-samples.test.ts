// P108: with real world samples, a check that answers policy_read with {} is sent back; the rewrite is kept.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { examine } from "../src/examiner.ts";

const tools = [
  { name: "helpdesk_get_ticket", inputSchema: { type: "object", properties: { ticket_id: {} }, required: ["ticket_id"] } },
  { name: "policy_read", inputSchema: { type: "object", properties: { page_id: {} }, required: ["page_id"] } },
  { name: "helpdesk_reply", inputSchema: { type: "object", properties: { ticket_id: {}, text: {}, idempotency_key: {} } } },
];
const mold = { product_id: "p", version: 1, client_name: "C", purpose: "x", rules: [{ id: "R1", text: "Reply to every ticket." }], decisions: [], success: [], open_questions: [], delivery_kinds: [{ kind: "ticket.created", meaning: "a ticket" }] };
const check = (id: string, policy: unknown) => ({
  id, title: id, rules: ["R1"], money: false,
  fixtures: { responses: [{ tool: "helpdesk_get_ticket", match: { ticket_id: "T1" }, result: { ticket_id: "T1", text: "hi" } }, { tool: "policy_read", match: { page_id: "p1" }, result: policy }] },
  steps: [{ kind: "ticket.created", payload: { ticket_id: "T1" }, virtual_now: "2026-01-01T00:00:00Z", expect_status: "handled" }],
  expect: [{ tool: "helpdesk_reply", match: { ticket_id: "T1" }, times: 1 }],
});

test("a check that fakes the real policy as empty is rejected and rewritten", async () => {
  const prompts: string[] = [];
  const replies = [
    { cases: [check("empty-policy", {})], samples: [check("s1", { text: "R1 real" })] },
    { cases: [check("real-policy", { text: "R1 real" })], samples: [] },
  ];
  const examiner = async (messages: { content: string }[]) => {
    prompts.push(messages[1].content);
    return { text: JSON.stringify(replies[prompts.length - 1] ?? { cases: [], samples: [] }), usage: { input_tokens: 0, output_tokens: 0 } };
  };
  const r = await examine({
    mold: mold as never, tools, fixturesFormat: "", examiner: examiner as never, storeDir: mkdtempSync(join(tmpdir(), "ex-")),
    worldSamples: [{ tool: "policy_read", args: { page_id: "returns" }, answer: { text: "R1 real" } }],
  });
  assert.match(prompts[0], /world_samples/);
  assert.deepEqual(r.cases.map((c) => c.id), ["real-policy"]);
  assert.match(r.rejected.map((x) => x.reason).join(" "), /policy_read with an empty result/);
});
