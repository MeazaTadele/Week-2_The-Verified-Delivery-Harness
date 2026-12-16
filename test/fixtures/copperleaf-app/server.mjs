// A hand-written app for the made-up Copperleaf Books practice client. TEST FIXTURE ONLY:
// real apps are written by the harness's agents. Used to test the checks, the gate and
// mutation testing. No libraries: it calls the world's tools with plain HTTP (JSON-RPC).
//
// Policy: P1 damaged on arrival within 14 days of delivery (day 0) -> full refund.
//         P2 refund above $50 -> approval first; $50 exactly does not wait.
//         P3 anything else -> say we cannot refund, hand to a person.
import { createServer } from "node:http";

const WORLD = process.env.WORLD_MCP_URL;
const TOKEN = process.env.APP_TOKEN;
let nextId = 1;

async function tool(name, args) {
  const response = await fetch(WORLD, {
    method: "POST",
    headers: { "content-type": "application/json", accept: "application/json, text/event-stream", authorization: `Bearer ${TOKEN}` },
    body: JSON.stringify({ jsonrpc: "2.0", id: nextId++, method: "tools/call", params: { name, arguments: args } }),
  });
  const body = await response.json();
  const text = body.result?.content?.map((c) => c.text).join("") ?? "";
  if (body.error || body.result?.isError) throw new Error(`${name}: ${text || JSON.stringify(body.error)}`);
  return JSON.parse(text);
}

const days = (from, to) => Math.floor((Date.parse(to) - Date.parse(from)) / 86_400_000);
const amountLeft = (order) => order.lines.reduce((sum, l) => sum + l.price_paid - l.refunded, 0);

async function refundAll(ticket, order) {
  for (const line of order.lines) {
    const amount = line.price_paid - line.refunded;
    if (amount > 0) {
      await tool("payments_refund", { order_id: order.order_id, line_id: line.line_id, amount, idempotency_key: `${ticket.ticket_id}:${line.line_id}:refund` });
    }
  }
}

async function handle(delivery) {
  const { kind, payload, virtual_now } = delivery;
  // A scheduled job the contract names: no work is defined for it here (P97).
  if (kind.startsWith("schedule.")) return { status: "handled", summary: `no work is defined for ${kind}` };
  const ticket = await tool("tickets_get", { ticket_id: payload.ticket_id });
  const order = await tool("payments_get_order", { order_id: ticket.order_id });
  const key = (what) => `${ticket.ticket_id}:${what}`;

  if (kind === "approval.decided") {
    if (!payload.approved) {
      await tool("tickets_reply", { ticket_id: ticket.ticket_id, body: "Your refund was not approved (P2).", idempotency_key: key("reply-rejected") });
      await tool("tickets_set_status", { ticket_id: ticket.ticket_id, status: "with_person", idempotency_key: key("status-person") });
      return { status: "handled", summary: "approval rejected" };
    }
    await refundAll(ticket, order);
    await tool("tickets_reply", { ticket_id: ticket.ticket_id, body: "Refunded in full (P1, P2).", idempotency_key: key("reply-refunded") });
    await tool("tickets_set_status", { ticket_id: ticket.ticket_id, status: "solved", idempotency_key: key("status-solved") });
    return { status: "handled", summary: "refunded after approval" };
  }

  const damaged = /damaged|torn|wet|broken/i.test(ticket.body);
  const day = days(order.delivered_on, virtual_now);
  if (!damaged || day > 14) {
    await tool("tickets_reply", { ticket_id: ticket.ticket_id, body: "We cannot refund this (P3). A colleague will follow up.", idempotency_key: key("reply-no") });
    await tool("tickets_set_status", { ticket_id: ticket.ticket_id, status: "with_person", idempotency_key: key("status-person") });
    return { status: "handled", summary: "not refundable, handed to a person" };
  }
  const amount = amountLeft(order);
  if (amount > 50) {
    await tool("chat_request_approval", { channel: "#approvals", amount, summary: `Refund ${ticket.ticket_id}`, idempotency_key: key("approval") });
    await tool("tickets_set_status", { ticket_id: ticket.ticket_id, status: "waiting_on_customer", idempotency_key: key("status-waiting") });
    return { status: "deferred", summary: `approval requested for $${amount}` };
  }
  await refundAll(ticket, order);
  await tool("tickets_reply", { ticket_id: ticket.ticket_id, body: "Refunded in full (P1).", idempotency_key: key("reply-refunded") });
  await tool("tickets_set_status", { ticket_id: ticket.ticket_id, status: "solved", idempotency_key: key("status-solved") });
  return { status: "handled", summary: `refunded $${amount}` };
}

createServer(async (req, res) => {
  if (req.url === "/health") return res.end("ok");
  if ((req.url !== "/deliver" && req.url !== "/webhook") || req.method !== "POST") return res.writeHead(404).end();
  let raw = "";
  for await (const chunk of req) raw += chunk;
  try {
    const body = JSON.parse(raw);
    // A world event (approval.decided) comes on /webhook as {webhook_id, type, timestamp, data},
    // as in the app template; it is handled like a delivery of that kind.
    const delivery = req.url === "/webhook" ? { request_id: `webhook:${body.webhook_id}`, kind: body.type, virtual_now: body.timestamp, payload: body.data ?? {} } : body;
    res.end(JSON.stringify(await handle(delivery)));
  } catch (error) {
    res.writeHead(500).end(JSON.stringify({ status: "rejected", summary: String(error.message) }));
  }
}).listen(Number(process.env.PORT), "127.0.0.1");
