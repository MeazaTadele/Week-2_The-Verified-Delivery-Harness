// The Relay transport (decision D15): the harness on the laptop connects OUT to Sim Hours,
// so no public address or tunnel is needed.
//
// The loop (from the contract, docs/brief/factory-contract.md):
//   endpoint_inbox_next (wait up to 20 s) -> endpoint_inbox_ack -> handle -> endpoint_reply
// An item's kind is one of: call (one of our four tools), health, webhook, probe.
// An item that is not acknowledged within 30 s is offered again with the same message_id.
//
// The contract does not show what an item looks like inside. So this file:
//   - accepts the likely field names (see toolOf / argsOf / webhookOf below), and
//   - writes every raw item, and the relay's own tool list, to the data folder
//     (relay-items.jsonl, relay-tools.json), so the first real connection shows the exact shape.
// Those files can hold the world's tokens: the data folder is never committed.
//
// Settings (in .env on the laptop, never committed):
//   SIMHOURS_RELAY_KEY   the swrelay.v1.… key Sim Hours shows once at registration (required)
//   SIMHOURS_RELAY_URL   default https://simhours.10academy.org/api/mcp/relay
//   DATA_DIR, DELIVER_DEADLINE_SECONDS, HARNESS_REPO_URL as for the HTTPS server

import { isMain } from "./is-main.ts";
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { createFrontDoor, type FrontDoorTool, type ToolOutcome } from "./front-door.ts";
import { Store, type Order } from "./store.ts";
import { Traffic } from "./traffic.ts";

type Item = Record<string, unknown>;
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj | undefined => (v && typeof v === "object" && !Array.isArray(v) ? (v as Obj) : undefined);

// The tool name and arguments of a "call" item, under whichever field name the relay uses.
// Seen on the first real connection (15 Dec 2026): an item has message_id, run_id, kind, sent_at,
// deadline, deadline_ms, delivery and tool. For a health item `delivery` was empty, so for a call
// the arguments are most likely in `delivery` (gap G23 until a real call confirms it).
export function toolOf(item: Item): string | undefined {
  const call = obj(item.call) ?? obj(item.request) ?? obj(item.payload) ?? obj(item.delivery);
  const params = obj(call?.params);
  const name = item.tool ?? item.name ?? call?.tool ?? call?.name ?? params?.name;
  return typeof name === "string" ? name : undefined;
}
export function argsOf(item: Item): Obj {
  const call = obj(item.call) ?? obj(item.request) ?? obj(item.payload) ?? obj(item.delivery);
  const params = obj(call?.params);
  const nested = obj(item.arguments) ?? obj(item.args) ?? obj(item.input) ?? obj(call?.arguments) ?? obj(call?.args) ?? obj(call?.input) ?? obj(params?.arguments);
  // If `delivery` is not a wrapper, it is the arguments themselves.
  return nested ?? obj(item.delivery) ?? {};
}
// A webhook item's id (for spotting repeats) and its body (the {type, timestamp, data} envelope).
export function webhookOf(item: Item): { id: string | undefined; body: Obj } {
  const headers = obj(item.headers);
  const delivery = obj(item.delivery);
  const dHeaders = obj(delivery?.headers);
  const body = obj(item.body) ?? obj(item.envelope) ?? obj(item.payload) ?? obj(item.webhook) ?? obj(delivery?.body) ?? delivery ?? {};
  const id = item.webhook_id ?? headers?.["webhook-id"] ?? delivery?.webhook_id ?? dHeaders?.["webhook-id"] ?? body.webhook_id ?? body.id;
  return { id: typeof id === "string" ? id : undefined, body };
}

export type RelayHandlers = {
  tools: Record<string, FrontDoorTool>;
  // What the app does with a webhook (approval.decided, refund.settled). Not built yet (gap G4).
  onWebhook: (id: string | undefined, body: Obj) => Promise<Obj>;
  // A probe asks whether the app is up. Answered from what is live.
  onProbe: (item: Item) => Promise<Obj>;
};

export type ReplyBody = { output: Obj } | { error: { code: string; message?: string } };

// What to reply to one item. Never throws: a failure becomes an error reply.
export async function handleItem(item: Item, h: RelayHandlers): Promise<ReplyBody> {
  try {
    switch (item.kind) {
      case "health": {
        const out = await h.tools.describe.run({});
        return out.ok ? { output: out.data } : { error: { code: "health_failed", message: out.error } };
      }
      case "call": {
        const name = toolOf(item);
        const tool = name ? h.tools[name] : undefined;
        if (!tool) return { error: { code: "unknown_tool", message: `no tool ${name ?? "(none named)"}` } };
        const parsed = z.object(tool.inputSchema).safeParse(argsOf(item));
        if (!parsed.success) return { error: { code: "invalid_arguments", message: parsed.error.message.slice(0, 1000) } };
        const out: ToolOutcome = await tool.run(parsed.data as Obj);
        return out.ok ? { output: out.data } : { error: { code: "tool_error", message: out.error } };
      }
      case "webhook": {
        const { id, body } = webhookOf(item);
        return { output: await h.onWebhook(id, body) };
      }
      case "probe":
        return { output: await h.onProbe(item) };
      default:
        return { error: { code: "unknown_kind", message: `unknown item kind ${String(item.kind)}` } };
    }
  } catch (error) {
    return { error: { code: "internal_error", message: (error as Error).message.slice(0, 1000) } };
  }
}

export type RelayOptions = {
  url: string;
  key: string;
  dataDir: string;
  handlers: RelayHandlers;
  pollers?: number; // how many inbox polls run at once (the relay allows at most 4)
  waitSeconds?: number; // how long one poll waits for an item (0-25)
};

// Connects and runs the loop until stop() is called.
export async function startRelay(options: RelayOptions): Promise<{ stop: () => Promise<void> }> {
  mkdirSync(options.dataDir, { recursive: true });
  const client = new Client({ name: "verified-delivery-harness", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(new URL(options.url), {
    requestInit: { headers: { authorization: `Bearer ${options.key}` } },
  });
  await client.connect(transport);

  // Keep the relay's own tool list, so we can read the exact schemas it uses.
  const listed = await client.listTools();
  writeFileSync(join(options.dataDir, "relay-tools.json"), JSON.stringify(listed, null, 2));

  const call = async (name: string, args: Obj): Promise<Obj> => {
    const result = (await client.callTool({ name, arguments: args })) as { structuredContent?: Obj; content?: { text?: string }[]; isError?: boolean };
    const text = result.content?.map((c) => c.text ?? "").join("") ?? "";
    if (result.isError) throw new Error(`${name}: ${text}`);
    return result.structuredContent ?? (text ? (JSON.parse(text) as Obj) : {});
  };

  // Replies already sent, by message_id: an item offered again gets the same reply.
  const replied = new Map<string, ReplyBody>();
  let running = true;

  async function poll(): Promise<void> {
    while (running) {
      try {
        const next = await call("endpoint_inbox_next", { wait_s: options.waitSeconds ?? 20 });
        const item = obj(next.item);
        if (!item) continue;
        appendFileSync(join(options.dataDir, "relay-items.jsonl"), JSON.stringify({ at: new Date().toISOString(), item }) + "\n");
        const messageId = String(item.message_id);
        await call("endpoint_inbox_ack", { message_id: messageId });

        let reply = replied.get(messageId);
        if (!reply) {
          reply = await handleItem(item, options.handlers);
          replied.set(messageId, reply);
        }
        const sent = await call("endpoint_reply", { message_id: messageId, ...reply });
        appendFileSync(join(options.dataDir, "relay-items.jsonl"), JSON.stringify({ at: new Date().toISOString(), reply_to: messageId, reply, sent }) + "\n");
        // One line per item in the terminal. Field names only, never values (they may hold tokens).
        const fields = obj(item.delivery) ? Object.keys(obj(item.delivery)!).join(",") : String(item.delivery);
        const outcome = "error" in reply ? `error ${reply.error.code}` : "ok";
        console.log(`item ${item.kind}${item.tool ? ` ${String(item.tool)}` : ""} -> ${outcome}, reply ${String(sent.status)} (delivery fields: ${fields})`);
      } catch (error) {
        if (!running) return;
        console.error(`relay: ${(error as Error).message}`);
        await new Promise((r) => setTimeout(r, 2000)); // a short pause before trying again
      }
    }
  }

  const loops = Array.from({ length: Math.min(options.pollers ?? 2, 4) }, () => poll());
  return {
    stop: async () => {
      running = false;
      await client.close();
      await Promise.allSettled(loops);
    },
  };
}

// Started directly (npm run relay): read the settings and connect.
if (isMain(import.meta.url)) {
  const key = process.env.SIMHOURS_RELAY_KEY;
  if (!key) {
    console.error("SIMHOURS_RELAY_KEY is not set. Put the swrelay.v1.… key Sim Hours showed at registration in .env.");
    process.exit(1);
  }
  const dataDir = process.env.DATA_DIR ?? "runtime";
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const store = new Store(dataDir);
  const traffic = new Traffic();
  const { tools } = createFrontDoor(store, {
    name: pkg.name,
    version: pkg.version,
    repoUrl: process.env.HARNESS_REPO_URL ?? "https://github.com/MeazaTadele/Week-2_The-Verified-Delivery-Harness",
    harnesses: [],
    models: [],
    deliverDeadlineSeconds: Number(process.env.DELIVER_DEADLINE_SECONDS ?? 60),
    traffic,
    onOrder: (order: Order) => {
      // During Check contract the world's address is synthetic: never start real work then.
      if (!String(order.world.mcp_url ?? "").startsWith("https://")) return console.log(`order ${order.order_id}: synthetic world, no work started`);
      console.log(`order ${order.order_id} queued (pipeline not built yet)`);
    },
  });
  console.log("relay: connecting to Sim Hours…");
  await startRelay({
    url: process.env.SIMHOURS_RELAY_URL ?? "https://simhours.10academy.org/api/mcp/relay",
    key,
    dataDir,
    handlers: {
      tools,
      onWebhook: async (id, body) => {
        console.log(`webhook ${id ?? "(no id)"} ${String(body.type)}: not handled yet (gap G4)`);
        return { received: true };
      },
      onProbe: async () => ({ ok: true, live: Object.fromEntries([...store.live].map(([p, v]) => [p, v.version])) }),
    },
  });
  console.log("relay connected; waiting for items");
}
