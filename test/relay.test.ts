// The Relay transport (D15) against a fake relay server that follows the contract's relay tools:
// endpoint_inbox_next, endpoint_inbox_ack, endpoint_reply.

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { startRelay, toolOf, argsOf } from "../src/relay.ts";
import { createFrontDoor } from "../src/front-door.ts";
import { Store } from "../src/store.ts";
import { Traffic } from "../src/traffic.ts";

const KEY = "swrelay.v1.test.key";
const PORT = 18791;
const inbox: Record<string, unknown>[] = [];
const replies: { message_id: string; body: Record<string, unknown> }[] = [];
const acked: string[] = [];
let authSeen = "";

const text = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data as Record<string, unknown> });
function relayServer() {
  const s = new McpServer({ name: "fake-relay", version: "0" });
  s.registerTool("endpoint_inbox_next", { inputSchema: { wait_s: z.number().optional() } }, async () => {
    const item = inbox.shift() ?? null;
    if (!item) await new Promise((r) => setTimeout(r, 50));
    return text({ item });
  });
  s.registerTool("endpoint_inbox_ack", { inputSchema: { message_id: z.string() } }, async ({ message_id }) => {
    acked.push(message_id);
    return text({ acked: true });
  });
  s.registerTool("endpoint_reply", { inputSchema: { message_id: z.string(), output: z.looseObject({}).optional(), error: z.looseObject({}).optional() } }, async (args) => {
    const { message_id, ...body } = args;
    const duplicate = replies.some((r) => r.message_id === message_id);
    replies.push({ message_id, body });
    return text({ status: duplicate ? "duplicate" : "accepted" });
  });
  return s;
}
const http = createServer(async (req, res) => {
  authSeen = String(req.headers.authorization ?? "");
  if (authSeen !== `Bearer ${KEY}`) return res.writeHead(401).end();
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(c as Buffer);
  const mcp = relayServer();
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  res.on("close", () => void transport.close());
  await mcp.connect(transport);
  await transport.handleRequest(req, res, chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined);
}).listen(PORT);

const dataDir = mkdtempSync(join(tmpdir(), "relay-"));
const store = new Store(join(dataDir, "store"));
const orders: string[] = [];
const { tools } = createFrontDoor(store, {
  name: "test-harness", version: "0.0.1", repoUrl: "https://example.test/repo", harnesses: [], models: [],
  deliverDeadlineSeconds: 10, traffic: new Traffic(), onOrder: (o) => orders.push(o.order_id),
});
const webhooks: (string | undefined)[] = [];
const runs: (string | undefined)[] = [];
const relay = await startRelay({
  url: `http://localhost:${PORT}/mcp`, key: KEY, dataDir, waitSeconds: 0,
  handlers: {
    tools,
    onWebhook: async (id, _body, runId) => {
      if (id === "slow") await new Promise((r) => setTimeout(r, 1500)); // like a delivery waiting on a model
      webhooks.push(id);
      runs.push(runId);
      return { received: true };
    },
    onProbe: async () => ({ ok: true }),
  },
});
after(async () => {
  await relay.stop();
  http.close();
});

async function replyFor(messageId: string, count = 1) {
  for (let i = 0; i < 100 && replies.filter((r) => r.message_id === messageId).length < count; i++) await new Promise((r) => setTimeout(r, 50));
  return replies.filter((r) => r.message_id === messageId);
}

test("field names: a call item's tool and arguments are found under several likely shapes", () => {
  assert.equal(toolOf({ tool: "describe" }), "describe");
  assert.equal(toolOf({ call: { name: "deliver" } }), "deliver");
  assert.equal(toolOf({ request: { method: "tools/call", params: { name: "order_status" } } }), "order_status");
  assert.deepEqual(argsOf({ call: { arguments: { a: 1 } } }), { a: 1 });
  assert.deepEqual(argsOf({ request: { params: { arguments: { b: 2 } } } }), { b: 2 });
  // The real relay item (seen 15 Dec): message_id, run_id, kind, sent_at, deadline, deadline_ms, delivery, tool.
  assert.equal(toolOf({ tool: "deliver", delivery: { request_id: "r" } }), "deliver");
  assert.deepEqual(argsOf({ tool: "deliver", delivery: { request_id: "r" } }), { request_id: "r" });
  assert.deepEqual(argsOf({ tool: "deliver", delivery: { arguments: { request_id: "r" } } }), { request_id: "r" });
});

test("the relay key is sent as a bearer token, and the relay's tool list is saved", () => {
  assert.equal(authSeen, `Bearer ${KEY}`);
  assert.match(readFileSync(join(dataDir, "relay-tools.json"), "utf8"), /endpoint_inbox_next/);
});

test("a health item is answered with describe; every item is acknowledged and logged", async () => {
  inbox.push({ message_id: "m-health", kind: "health" });
  const [r] = await replyFor("m-health");
  assert.equal((r.body.output as { contract_version: string }).contract_version, "1");
  assert.ok(acked.includes("m-health"));
  assert.match(readFileSync(join(dataDir, "relay-items.jsonl"), "utf8"), /m-health/);
});

test("a call item runs the tool; the same message offered again gets the same reply and the order is taken once", async () => {
  const order = {
    message_id: "m-order", kind: "call", tool: "submit_order",
    arguments: { order_id: "o1", run_id: "r1", kind: "new_product", client_name: "C", request_text: "Build", world: { mcp_url: "synthetic" }, virtual_now: "2026-12-14T08:00:00Z" },
  };
  inbox.push(order);
  await replyFor("m-order");
  inbox.push(order); // offered again (as after 30 s without an acknowledgement)
  const both = await replyFor("m-order", 2);
  assert.deepEqual(both[0].body, both[1].body);
  assert.equal((both[0].body.output as { accepted: boolean }).accepted, true);
  assert.deepEqual(orders, ["o1"]);
});

test("bad arguments and unknown tools get an error reply, not a crash", async () => {
  inbox.push({ message_id: "m-bad", kind: "call", tool: "deliver", arguments: { product_id: 5 } });
  inbox.push({ message_id: "m-unknown", kind: "call", tool: "no_such_tool", arguments: {} });
  const [bad] = await replyFor("m-bad");
  const [unknown] = await replyFor("m-unknown");
  assert.equal((bad.body.error as { code: string }).code, "invalid_arguments");
  assert.equal((unknown.body.error as { code: string }).code, "unknown_tool");
});

test("a webhook item reaches the webhook handler with its id", async () => {
  inbox.push({ message_id: "m-hook", run_id: "run-7", kind: "webhook", webhook_id: "wh-1", body: { type: "approval.decided", data: {} } });
  const [r] = await replyFor("m-hook");
  assert.deepEqual(r.body.output, { received: true });
  assert.deepEqual(webhooks, ["wh-1"]);
  assert.deepEqual(runs, ["run-7"]); // the run tells the harness which product's live app gets it
});

test("a slow item does not hold up the next one (items are handled side by side)", async () => {
  inbox.push({ message_id: "m-slow", kind: "webhook", webhook_id: "slow", body: { type: "approval.decided", data: {} } });
  inbox.push({ message_id: "m-quick", kind: "health" });
  await replyFor("m-slow");
  const order = replies.map((x) => x.message_id).filter((id) => id === "m-slow" || id === "m-quick");
  assert.deepEqual(order, ["m-quick", "m-slow"]);
});
