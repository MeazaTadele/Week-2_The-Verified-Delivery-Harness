// The web server around the front door.
//
//   POST /mcp     MCP over Streamable HTTP (what Sim Hours calls). Every call must carry a
//                 valid Standard Webhooks signature no more than 5 minutes old.
//
// A repeated webhook-id (Sim Hours retries a call once with the same id) is let through:
// the contract says "never act twice on a repeated webhook-id; return the first result",
// and every tool already does that on its own (the same order_id or request_id gives the
// first answer and changes nothing; describe and order_status change nothing).
//   GET  /health  "I am running", for our own checks and the tunnel test. Not signed.
//
// Settings come from environment variables (kept in .env on the laptop, never committed):
//   SIMHOURS_WEBHOOK_SECRET   the whsec_... registration secret Sim Hours shows once (required)
//   PORT                      port to listen on (default 8787)
//   DATA_DIR                  where the store keeps its files (default runtime/)
//   DELIVER_DEADLINE_SECONDS  the scenario's deadline per delivery (default 60)
//   HARNESS_REPO_URL          the harness repository, reported by describe

import { pathToFileURL } from "node:url";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { readFileSync } from "node:fs";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { checkSignature } from "./signature.ts";
import { Store, type Order } from "./store.ts";
import { createFrontDoor } from "./front-door.ts";
import { Traffic } from "./traffic.ts";

const MAX_BODY_BYTES = 1_000_000;

export type ServerOptions = {
  secret: string;
  port: number;
  dataDir: string;
  deliverDeadlineSeconds: number;
  repoUrl: string;
  onOrder?: (order: Order) => void;
  now?: () => number; // Unix seconds; tests can replace it
};

// Reads the whole request body as bytes. The signature is over these exact bytes.
async function readBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw new Error("request body too large");
    chunks.push(chunk as Buffer);
  }
  return Buffer.concat(chunks);
}

export function startServer(options: ServerOptions): { server: Server; store: Store; traffic: Traffic } {
  const now = options.now ?? (() => Math.floor(Date.now() / 1000));
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const store = new Store(options.dataDir);
  const traffic = new Traffic();

  const { buildServer } = createFrontDoor(store, {
    name: pkg.name,
    version: pkg.version,
    repoUrl: options.repoUrl,
    harnesses: [], // filled in when the stage table is decided (D7)
    models: [],
    deliverDeadlineSeconds: options.deliverDeadlineSeconds,
    traffic,
    // The harness pipeline is not built yet: orders are received and wait in "queued".
    onOrder: options.onOrder ?? ((order) => console.log(`order ${order.order_id} queued (pipeline not built yet)`)),
  });

  const server = createServer(async (req, res) => {
    const send = (code: number, body: unknown) => {
      res.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body));
    };
    try {
      const path = new URL(req.url ?? "/", "http://localhost").pathname;

      if (req.method === "GET" && path === "/health") return send(200, { ok: true });
      if (path !== "/mcp") return send(404, { error: "not found" });
      if (req.method !== "POST") return send(405, { error: "only POST is served" });

      // 1. Check the call came from Sim Hours.
      const body = await readBody(req);
      const header = (name: string) => req.headers[name] as string | undefined;
      const check = checkSignature(
        { id: header("webhook-id"), timestamp: header("webhook-timestamp"), signature: header("webhook-signature") },
        body,
        options.secret,
        now(),
      );
      if (!check.ok) {
        console.warn(`rejected call: ${check.reason}`);
        return send(401, { error: check.reason });
      }
      // 2. A repeated webhook-id is noted in the log but answered normally (see the top of the file).
      if (!store.rememberWebhookId(header("webhook-id")!, now())) console.log(`repeated webhook-id ${header("webhook-id")}: answering with the first result`);

      // 3. Hand the call to the MCP tools. Stateless: a new server and transport per request.
      const mcp = buildServer();
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on("close", () => {
        void transport.close();
        void mcp.close();
      });
      await mcp.connect(transport);
      await transport.handleRequest(req, res, JSON.parse(body.toString("utf8")));
    } catch (error) {
      console.error(error);
      if (!res.headersSent) send(400, { error: (error as Error).message });
    }
  });

  server.listen(options.port);
  return { server, store, traffic };
}

// Started directly (npm start): read the settings and listen.
// pathToFileURL makes this work on Windows too (C:\... becomes file:///C:/...).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const secret = process.env.SIMHOURS_WEBHOOK_SECRET;
  if (!secret) {
    console.error("SIMHOURS_WEBHOOK_SECRET is not set. For a local test, make one with: node scripts/new-secret.ts");
    process.exit(1);
  }
  const port = Number(process.env.PORT ?? 8787);
  startServer({
    secret,
    port,
    dataDir: process.env.DATA_DIR ?? "runtime",
    deliverDeadlineSeconds: Number(process.env.DELIVER_DEADLINE_SECONDS ?? 60),
    repoUrl: process.env.HARNESS_REPO_URL ?? "https://github.com/MeazaTadele/Week-2_The-Verified-Delivery-Harness",
  });
  console.log(`front door listening on http://localhost:${port}/mcp`);
}
