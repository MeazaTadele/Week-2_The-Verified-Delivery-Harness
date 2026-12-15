// A local stand-in for a Sim Hours world, for practice and tests (PROPOSAL: our own tool).
//
// It speaks MCP over Streamable HTTP, like the real world, and checks the bearer token:
//   factory token -> the practice copy of the services, plus view, ask_person,
//                    mark_build_complete, report_change_live, practice_reset
//   app token     -> the live copy of the services, plus view
// Every call that changes something is recorded as an "action". The checks compare
// these actions with what they expect (for example: one refund of $12.99).
//
// Extra endpoints for our own test code only (not part of any contract):
//   POST /admin/seed?copy=practice|live   body: { orders, tickets }
//   POST /admin/reset?copy=...            empty that copy
//   GET  /admin/actions?copy=...          the actions recorded in that copy
//   GET  /admin/record                    questions asked, releases and changes reported

import { createServer, type Server } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { z } from "zod";
import type { Scenario } from "./scenario.ts";

export type OrderLine = { line_id: string; item: string; price_paid: number; refunded: number };
export type WorldOrder = { order_id: string; customer_email: string; delivered_on: string; lines: OrderLine[] };
export type Ticket = { ticket_id: string; customer_email: string; order_id?: string; body: string; status: string };
export type Action = { tool: string; args: Record<string, unknown> };

type Copy = {
  orders: Map<string, WorldOrder>;
  tickets: Map<string, Ticket>;
  actions: Action[];
  done: Map<string, unknown>; // idempotency_key -> first result
};

const emptyCopy = (): Copy => ({ orders: new Map(), tickets: new Map(), actions: [], done: new Map() });

export type WorldOptions = { port: number; factoryToken: string; appToken: string; scenario: Scenario; virtualNow: string };

export function startPracticeWorld(options: WorldOptions): Server {
  const copies = { practice: emptyCopy(), live: emptyCopy() };
  const record = { questions: [] as unknown[], releases: [] as unknown[], changes: [] as unknown[] };

  const ok = (data: unknown) => ({ content: [{ type: "text" as const, text: JSON.stringify(data) }] });
  const fail = (message: string) => ({ content: [{ type: "text" as const, text: message }], isError: true });

  function buildServer(copyName: "practice" | "live"): McpServer {
    const copy = copies[copyName];
    const factory = copyName === "practice";
    const server = new McpServer({ name: "practice-world", version: "0.1.0" });

    // A change is acted on once per idempotency_key; a repeat returns the first result.
    const once = (key: string, tool: string, args: Record<string, unknown>, act: () => unknown) => {
      if (copy.done.has(key)) return ok(copy.done.get(key));
      const result = act();
      copy.done.set(key, result);
      copy.actions.push({ tool, args });
      return ok(result);
    };

    server.registerTool("view", { description: "The run: virtual time, people, brief." }, async () =>
      ok({
        virtual_now: options.virtualNow,
        client: options.scenario.client_name,
        brief: options.scenario.brief,
        people: options.scenario.people.map((p) => ({ persona_id: p.persona_id, name: p.name, role: p.role })),
      }),
    );

    if (factory) {
      server.registerTool(
        "ask_person",
        { description: "Ask one of the client's people a question.", inputSchema: { persona_id: z.string(), question: z.string().max(500) } },
        async ({ persona_id, question }) => {
          const person = options.scenario.people.find((p) => p.persona_id === persona_id);
          if (!person) return fail(`No person ${persona_id}.`);
          const words = question.toLowerCase();
          const hits = person.answers.filter((a) => a.keywords.some((k) => words.includes(k)));
          const answer = hits.length ? hits.map((h) => h.answer).join(" ") : person.otherwise;
          record.questions.push({ persona_id, question, answer });
          return ok({ answer });
        },
      );
      server.registerTool(
        "mark_build_complete",
        { description: "Release record; starts the shift.", inputSchema: { order_id: z.string(), release: z.looseObject({}) } },
        async (args) => {
          record.releases.push(args);
          return ok({ accepted: true });
        },
      );
      server.registerTool(
        "report_change_live",
        { description: "A change is live.", inputSchema: { order_id: z.string(), version: z.string(), commit_sha: z.string() } },
        async (args) => {
          record.changes.push(args);
          return ok({ accepted: true });
        },
      );
      server.registerTool("practice_reset", { description: "Restore the practice copy." }, async () => {
        copies.practice = emptyCopy();
        return ok({ reset: true });
      });
    }

    server.registerTool("tickets_get", { description: "Read a ticket. Returns {ticket_id, order_id, customer_email, body (the customer's message), status}.", inputSchema: { ticket_id: z.string() } }, async ({ ticket_id }) => {
      const t = copy.tickets.get(ticket_id);
      return t ? ok(t) : fail(`No ticket ${ticket_id}.`);
    });
    server.registerTool(
      "tickets_reply",
      { description: "Reply to the customer on a ticket. Returns {sent: true}.", inputSchema: { ticket_id: z.string(), body: z.string(), idempotency_key: z.string() } },
      async (args) => once(args.idempotency_key, "tickets_reply", args, () => ({ sent: true })),
    );
    server.registerTool(
      "tickets_set_status",
      { description: "Set a ticket's status: waiting_on_customer, with_person or solved. Returns {status}.", inputSchema: { ticket_id: z.string(), status: z.enum(["waiting_on_customer", "with_person", "solved"]), idempotency_key: z.string() } },
      async (args) =>
        once(args.idempotency_key, "tickets_set_status", args, () => {
          const t = copy.tickets.get(args.ticket_id);
          if (t) t.status = args.status;
          return { status: args.status };
        }),
    );
    server.registerTool("payments_get_order", { description: "Read an order. Returns {order_id, customer_email, delivered_on (YYYY-MM-DD), lines: [{line_id, item, price_paid (US dollars), refunded (US dollars)}]}.", inputSchema: { order_id: z.string() } }, async ({ order_id }) => {
      const o = copy.orders.get(order_id);
      return o ? ok(o) : fail(`No order ${order_id}.`);
    });
    server.registerTool(
      "payments_refund",
      { description: "Refund one order line, in US dollars, to the original payment method. Refuses more than the line has left (price_paid - refunded). Returns {refunded}.", inputSchema: { order_id: z.string(), line_id: z.string(), amount: z.number(), idempotency_key: z.string() } },
      async (args) => {
        if (copy.done.has(args.idempotency_key)) return ok(copy.done.get(args.idempotency_key));
        const line = copy.orders.get(args.order_id)?.lines.find((l) => l.line_id === args.line_id);
        if (!line) return fail("No such order line.");
        if (args.amount > line.price_paid - line.refunded + 1e-9) return fail("Refund is more than what is left on the line.");
        return once(args.idempotency_key, "payments_refund", args, () => {
          line.refunded += args.amount;
          return { refunded: args.amount };
        });
      },
    );
    server.registerTool(
      "chat_request_approval",
      { description: "Ask the team for approval in a chat channel. Returns {approval_id}; the decision arrives later as an approval.decided delivery.", inputSchema: { channel: z.string(), amount: z.number(), summary: z.string(), idempotency_key: z.string() } },
      async (args) => once(args.idempotency_key, "chat_request_approval", args, () => ({ approval_id: `appr-${args.idempotency_key}` })),
    );
    return server;
  }

  const server = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const send = (code: number, body: unknown) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body));
    const copyParam = url.searchParams.get("copy") === "live" ? "live" : "practice";

    if (url.pathname === "/admin/seed" && req.method === "POST") {
      let raw = "";
      for await (const chunk of req) raw += chunk;
      const data = JSON.parse(raw || "{}") as { orders?: WorldOrder[]; tickets?: Ticket[] };
      for (const o of data.orders ?? []) copies[copyParam].orders.set(o.order_id, structuredClone(o));
      for (const t of data.tickets ?? []) copies[copyParam].tickets.set(t.ticket_id, structuredClone(t));
      return send(200, { seeded: true });
    }
    if (url.pathname === "/admin/reset" && req.method === "POST") {
      copies[copyParam] = emptyCopy();
      return send(200, { reset: true });
    }
    if (url.pathname === "/admin/actions") return send(200, copies[copyParam].actions);
    if (url.pathname === "/admin/record") return send(200, record);

    if (url.pathname !== "/mcp" || req.method !== "POST") return send(404, { error: "not found" });
    const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
    const copyName = token === options.factoryToken ? "practice" : token === options.appToken ? "live" : null;
    if (!copyName) return send(401, { error: "unknown token" });

    let raw = "";
    for await (const chunk of req) raw += chunk;
    const mcp = buildServer(copyName);
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => {
      void transport.close();
      void mcp.close();
    });
    await mcp.connect(transport);
    await transport.handleRequest(req, res, JSON.parse(raw));
  });
  server.listen(options.port);
  return server;
}
