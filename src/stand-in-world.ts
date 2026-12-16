// The stand-in world (D20): where the hidden checks run.
//
// The real Sim Hours world cannot set up a check's situation or list what an app did, so the gate
// runs each check against this local copy of the client's services instead. It is made from the
// real world's own published tool list (names, descriptions, input and output formats), so the app
// calls exactly the same tools here as in the shift.
//
// A check's fixtures say what happens, in data:
//   { "responses": [ { "tool": "payments_get_order", "match": { "order_id": "A-1" }, "result": { ... } } ],
//     "errors":    [ { "tool": "helpdesk_reply", "error": "503 service unavailable", "times": 1 } ] }
//   responses  what a tool answers when its arguments match (first match wins);
//   errors     the first `times` matching calls fail with this error (an outage, a refusal).
//
// A tool whose input has an `idempotency_key` changes something (the contract: "every call that
// changes something takes an idempotency_key"). Those calls are recorded as actions, which the
// check compares with what it expects. A repeat with the same key returns the first answer and
// is not recorded twice, as in the real world. A changing call with no response gets { ok: true }.
// A reading call with no response gets a not_found error.
//
// Admin endpoints, the same as our practice world's, so the gate's runner works unchanged:
//   POST /admin/reset   POST /admin/seed (body: fixtures)   GET /admin/actions
import { createServer, type Server as HttpServer } from "node:http";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";
import { valueMatches } from "./checks/case.ts";

export type PublishedTool = { name: string; description?: string; inputSchema: Record<string, unknown>; outputSchema?: Record<string, unknown> };
type Response = { tool: string; match?: Record<string, unknown>; result: unknown };
type Failure = { tool: string; match?: Record<string, unknown>; error: string; times?: number; used?: number };
type Action = { tool: string; args: Record<string, unknown>; read?: boolean };

export function isChangingTool(tool: PublishedTool): boolean {
  const props = (tool.inputSchema?.properties ?? {}) as Record<string, unknown>;
  return "idempotency_key" in props;
}

const matches = (match: Record<string, unknown> | undefined, args: Record<string, unknown>) =>
  Object.entries(match ?? {}).every(([k, v]) => valueMatches(v, args[k]));

export function startStandInWorld(options: { tools: PublishedTool[]; port?: number }): Promise<{ url: string; server: HttpServer }> {
  const byName = new Map(options.tools.map((t) => [t.name, t]));
  let responses: Response[] = [];
  let failures: Failure[] = [];
  let actions: Action[] = [];
  let done = new Map<string, unknown>(); // tool + idempotency_key -> first answer

  function call(name: string, args: Record<string, unknown>): { result?: unknown; error?: string } {
    const tool = byName.get(name);
    if (!tool) return { error: `unknown_tool: ${name}` };
    // As in the real world (Factory contract, teamchat): a channel name written with "#" is unknown (G68).
    for (const [key, value] of Object.entries(args)) {
      if (/channel/i.test(key) && typeof value === "string" && value.startsWith("#")) return { error: `channel_unknown: ${value} (pass channel names without #)` };
    }
    const failure = failures.find((f) => f.tool === name && matches(f.match, args) && (f.used ?? 0) < (f.times ?? 1));
    if (failure) {
      failure.used = (failure.used ?? 0) + 1;
      return { error: failure.error };
    }
    const changing = isChangingTool(tool);
    const key = changing ? `${name}|${String(args.idempotency_key ?? "")}` : "";
    if (changing && args.idempotency_key !== undefined && done.has(key)) return { result: done.get(key) };
    const response = responses.find((r) => r.tool === name && matches(r.match, args));
    // Reading calls are recorded too, marked read: true (C11 cause A: a check that expected the app
    // to read the order could never pass, because only changing calls were written down).
    if (!changing) actions.push({ tool: name, args: structuredClone(args), read: true });
    if (!changing && !response) return { error: `not_found: ${name} has no record for ${JSON.stringify(args)}` };
    const result = response ? structuredClone(response.result) : { ok: true };
    if (changing) {
      actions.push({ tool: name, args: structuredClone(args) });
      if (args.idempotency_key !== undefined) done.set(key, result);
    }
    return { result };
  }

  function mcp(): Server {
    const server = new Server({ name: "stand-in-world", version: "0.1.0" }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: options.tools.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema as { type: "object" } })),
    }));
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const outcome = call(request.params.name, (request.params.arguments ?? {}) as Record<string, unknown>);
      if (outcome.error) return { isError: true, content: [{ type: "text", text: outcome.error }] };
      const result = outcome.result;
      const structured = result && typeof result === "object" && !Array.isArray(result) ? (result as Record<string, unknown>) : { value: result };
      return { content: [{ type: "text", text: JSON.stringify(result) }], structuredContent: structured };
    });
    return server;
  }

  const http = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", "http://localhost");
    const send = (code: number, body: unknown) => res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body));
    let raw = "";
    for await (const chunk of req) raw += chunk;
    if (url.pathname === "/admin/reset" && req.method === "POST") {
      responses = []; failures = []; actions = []; done = new Map();
      return send(200, { reset: true });
    }
    if (url.pathname === "/admin/seed" && req.method === "POST") {
      const fixtures = JSON.parse(raw || "{}") as { responses?: Response[]; errors?: Failure[] };
      responses.push(...(fixtures.responses ?? []));
      failures.push(...(fixtures.errors ?? []).map((f) => ({ ...f, used: 0 })));
      return send(200, { seeded: true });
    }
    if (url.pathname === "/admin/actions") return send(200, actions);
    if (url.pathname !== "/mcp" || req.method !== "POST") return send(404, { error: "not found" });
    const server = mcp();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on("close", () => { void transport.close(); void server.close(); });
    await server.connect(transport);
    await transport.handleRequest(req, res, JSON.parse(raw));
  });
  return new Promise((resolve) => http.listen(options.port ?? 0, "127.0.0.1", () => {
    const address = http.address();
    resolve({ url: `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`, server: http });
  }));
}
