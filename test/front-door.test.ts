// End-to-end tests of the front door: a real server, called the way Sim Hours will call it.

import { test, after } from "node:test";
import { randomBytes } from "node:crypto";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../src/server.ts";
import { Webhook } from "standardwebhooks";
import { callTool } from "../scripts/call.ts";

// A fresh random secret on every run: no secret is ever stored in the repository.
const SECRET = `whsec_${randomBytes(24).toString("base64")}`;
const PORT = 18787;
const URL_ = `http://localhost:${PORT}/mcp`;

const ordersSeen: string[] = [];
const { server, store } = startServer({
  secret: SECRET,
  port: PORT,
  dataDir: mkdtempSync(join(tmpdir(), "front-door-")),
  deliverDeadlineSeconds: 10,
  repoUrl: "https://example.test/harness",
  onOrder: (order) => ordersSeen.push(order.order_id),
});

// A stand-in for a running app version: counts how often it is called.
let appCalls = 0;
const fakeApp = createServer((req, res) => {
  appCalls++;
  setTimeout(() => res.end(JSON.stringify({ status: "handled", summary: "refunded $172 (R1, R5)" })), 200);
}).listen(18788);

after(() => {
  server.close();
  fakeApp.close();
});

const call = (tool: string, args: Record<string, unknown> = {}) =>
  callTool(URL_, SECRET, tool, args).then((r) => r.structuredContent as Record<string, any>);

const order = {
  order_id: "ord-1",
  run_id: "run-1",
  kind: "new_product",
  client_name: "Halden Trail",
  request_text: "Refund desk",
  world: { mcp_url: "https://world.test/mcp", factory_token: "f", app_token: "a", expires_at: "x", inbound_url: "kept" },
  virtual_now: "2026-12-14T09:00:00Z",
};

test("describe answers with contract version 1", async () => {
  const d = await call("describe");
  assert.equal(d.contract_version, "1");
  assert.equal(d.repo_url, "https://example.test/harness");
});

test("the same order_id twice is one order", async () => {
  const first = await call("submit_order", order);
  const second = await call("submit_order", order);
  assert.equal(first.accepted, true);
  assert.deepEqual(second, first); // exactly the first answer (Check contract rule "idempotent")
  assert.equal(store.orders.size, 1);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(ordersSeen, ["ord-1"]); // the pipeline was started once
  assert.equal(store.orders.get("ord-1")!.world.inbound_url, "kept"); // unknown world fields are kept
});

test("a new run that reuses an order id starts a new order (P67)", async () => {
  const again = await call("submit_order", { ...order, run_id: "run-2" });
  assert.equal(again.accepted, true);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(ordersSeen, ["ord-1", "ord-1"]); // started a second time, for the new run
  assert.equal(store.orders.get("ord-1")!.run_id, "run-2");
  // Back to the first run's state for the tests below.
  await call("submit_order", order);
  ordersSeen.splice(0);
  ordersSeen.push("ord-1");
});

test("order_status reports the order's state", async () => {
  const s = await call("order_status", { order_id: "ord-1" });
  assert.equal(s.state, "queued");
  // No field is sent as null: there is no release yet, so release is left out (rule "output_schema").
  assert.equal("release" in s, false);
  assert.ok(Object.values(s).every((v) => v !== null));
});

test("deliver with no live version is rejected, and not kept as the final answer", async () => {
  const d = { product_id: "product-ord-1", request_id: "req-0", kind: "ticket.created", virtual_now: "t", payload: {} };
  const r = await call("deliver", d);
  assert.equal(r.status, "rejected");
  assert.equal("served_by_version" in r, false); // no version served it, so the field is left out, not null
  assert.ok(Object.values(r).every((v) => v !== null));
  assert.equal(store.deliveries.has("req-0"), false);
});

test("deliver goes to the live version; the same request_id twice reaches the app once", async () => {
  store.setLive("product-ord-1", { version: "v1", url: "http://localhost:18788" });
  const d = { product_id: "product-ord-1", request_id: "req-1", kind: "ticket.created", virtual_now: "t", payload: { ticket_id: "T1" } };
  const before = appCalls;
  // Two at once (the second arrives while the first is still being worked on), then one more later.
  const [a, b] = await Promise.all([call("deliver", d), call("deliver", d)]);
  const c = await call("deliver", d);
  assert.equal(a.status, "handled");
  assert.equal(a.served_by_version, "v1");
  assert.deepEqual(b, a);
  assert.deepEqual(c, a);
  assert.equal(appCalls - before, 1);
});

test("a request id reused in a NEW run reaches the new app; it is not answered from the old run (P103, G89)", async () => {
  // Sim Hours reuses request ids ("CK-1", "schedule-1") in every run of a scenario.
  const d = { product_id: "product-ord-1", request_id: "req-1", kind: "ticket.created", virtual_now: "t", payload: { ticket_id: "T1" } };
  await call("submit_order", { ...order, run_id: "run-2" });
  store.setLive("product-ord-1", { version: "v1", url: "http://localhost:18788" });
  const before = appCalls;
  await call("deliver", d);
  assert.equal(appCalls - before, 1, "the app was asked again in run-2");
  await call("deliver", d);
  assert.equal(appCalls - before, 1, "within run-2 the repeat is still answered from the store");
});

test("an unsigned call is refused", async () => {
  const res = await fetch(URL_, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
  });
  assert.equal(res.status, 401);
});

test("a repeated webhook-id (Sim Hours' retry) gets the first result, and the order is taken once", async () => {
  // Sign one submit_order, then send it twice with exactly the same headers, as a retry would.
  const args = {
    order_id: "o-retry", run_id: "r1", kind: "new_product", client_name: "Test client", request_text: "Build it.",
    world: { mcp_url: "synthetic" }, virtual_now: "2026-12-14T08:00:00Z",
  };
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "submit_order", arguments: args } });
  const sentAt = new Date();
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "webhook-id": "msg_retry_test",
    "webhook-timestamp": String(Math.floor(sentAt.getTime() / 1000)),
    "webhook-signature": new Webhook(SECRET).sign("msg_retry_test", sentAt, body),
  };
  const first = await fetch(URL_, { method: "POST", headers, body });
  const second = await fetch(URL_, { method: "POST", headers, body });
  assert.equal(first.status, 200);
  assert.equal(second.status, 200);
  const result = async (r: Response) => ((await r.json()) as { result: { structuredContent: { accepted: boolean; product_id: string } } }).result.structuredContent;
  const [a, b] = [await result(first), await result(second)];
  assert.equal(a.accepted, true);
  assert.equal(b.accepted, true);
  assert.equal(a.product_id, b.product_id);
  assert.equal([...store.orders.values()].filter((o) => o.order_id === "o-retry").length, 1);
});
