// Tests of the stand-in world (D20): the place the hidden checks run.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startStandInWorld, isChangingTool, type PublishedTool } from "../src/stand-in-world.ts";
import { connectWorld } from "../src/world-client.ts";
import { practiceWorldAdapter } from "../src/checks/runner.ts";

const tools: PublishedTool[] = [
  { name: "payments_get_order", inputSchema: { type: "object", properties: { order_id: { type: "string" } } } },
  { name: "payments_refund", inputSchema: { type: "object", properties: { order_id: { type: "string" }, amount: { type: "number" }, idempotency_key: { type: "string" } } } },
  { name: "helpdesk_reply", inputSchema: { type: "object", properties: { ticket_id: { type: "string" }, body: { type: "string" }, idempotency_key: { type: "string" } } } },
];
const world = await startStandInWorld({ tools });
after(() => world.server.close());
const admin = practiceWorldAdapter(world.url); // the gate's own adapter works unchanged
const client = await connectWorld(`${world.url}/mcp`, "any-token");
after(() => client.close());

test("a tool changes something exactly when its input takes an idempotency_key", () => {
  assert.equal(isChangingTool(tools[0]), false);
  assert.equal(isChangingTool(tools[1]), true);
});

test("it publishes the real world's tools", async () => {
  assert.deepEqual((await client.tools()).map((t) => t.name), ["payments_get_order", "payments_refund", "helpdesk_reply"]);
});

test("reading tools answer from the check's fixtures; an unknown record is not_found", async () => {
  await admin.reset();
  await admin.seed({ responses: [{ tool: "payments_get_order", match: { order_id: "A-1" }, result: { order_id: "A-1", paid_cents: 42000 } }] });
  assert.deepEqual(await client.call("payments_get_order", { order_id: "A-1" }), { order_id: "A-1", paid_cents: 42000 });
  await assert.rejects(client.call("payments_get_order", { order_id: "B-2" }), /not_found/);
});

test("changing calls are recorded once per idempotency key; reading calls are recorded, marked read (C11, cause A)", async () => {
  await admin.reset();
  await admin.seed({ responses: [{ tool: "payments_get_order", result: { order_id: "A-1" } }] });
  await client.call("payments_get_order", { order_id: "A-1" });
  await client.call("payments_refund", { order_id: "A-1", amount: 412, idempotency_key: "k1" });
  await client.call("payments_refund", { order_id: "A-1", amount: 412, idempotency_key: "k1" }); // a repeat
  await client.call("helpdesk_reply", { ticket_id: "T-1", body: "Refunded (R1)", idempotency_key: "k2" });
  assert.deepEqual(await admin.actions(), [
    { tool: "payments_get_order", args: { order_id: "A-1" }, read: true },
    { tool: "payments_refund", args: { order_id: "A-1", amount: 412, idempotency_key: "k1" } },
    { tool: "helpdesk_reply", args: { ticket_id: "T-1", body: "Refunded (R1)", idempotency_key: "k2" } },
  ]);
});

test("an outage in the fixtures fails the first calls, then the tool works", async () => {
  await admin.reset();
  await admin.seed({ errors: [{ tool: "helpdesk_reply", error: "503 service unavailable", times: 1 }] });
  await assert.rejects(client.call("helpdesk_reply", { ticket_id: "T-1", body: "hi", idempotency_key: "k3" }), /503/);
  await client.call("helpdesk_reply", { ticket_id: "T-1", body: "hi", idempotency_key: "k3" });
  assert.equal((await admin.actions()).length, 1);
});

test('a channel written with "#" is refused, as in the real world (G68)', async () => {
  await admin.reset();
  await assert.rejects(client.call("helpdesk_reply", { ticket_id: "T-1", body: "hi", channel: "#refund-approvals", idempotency_key: "k4" }), /channel_unknown/);
  await client.call("helpdesk_reply", { ticket_id: "T-1", body: "hi", channel: "refund-approvals", idempotency_key: "k4" });
  assert.equal((await admin.actions()).length, 1);
});
