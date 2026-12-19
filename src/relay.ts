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
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { type FrontDoorTool, type ToolOutcome } from "./front-door.ts";
import { startHarness } from "./harness.ts";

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
  // A webhook from the world (approval.decided, refund.settled), passed to the live app of its run.
  onWebhook: (id: string | undefined, body: Obj, runId: string | undefined) => Promise<Obj>;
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
        return { output: await h.onWebhook(id, body, typeof item.run_id === "string" ? item.run_id : undefined) };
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

// How late an item reached us (G67). In practice run 4 the schedule-1 item was logged 90 s after
// Sim Hours' sent_at and 30 s after its deadline, yet the reply was accepted. Two causes fit: the
// laptop's clock differs from Sim Hours', or this process was too busy to take the item. Each item
// now records both numbers: lag_ms (our clock minus sent_at) and loop_stall_ms (the longest time
// this process could not run anything since the previous item). A steady lag on every item, even
// when idle, means a clock difference; a lag that comes with a stall means the relay was blocked.
// The process id of another relay using this runtime folder, or null. A lock file holds the id;
// a stale file (its process has ended) does not count.
export function otherRelayRunning(dataDir: string, myPid: number): number | null {
  const file = join(dataDir, "relay.lock");
  if (!existsSync(file)) return null;
  const pid = Number(readFileSync(file, "utf8").trim());
  if (!Number.isInteger(pid) || pid <= 0 || pid === myPid) return null;
  try {
    process.kill(pid, 0); // only asks whether the process exists; sends nothing
    return pid;
  } catch {
    return null;
  }
}

export function claimRelayLock(dataDir: string, pid: number): void {
  mkdirSync(dataDir, { recursive: true });
  const file = join(dataDir, "relay.lock");
  writeFileSync(file, String(pid));
  const release = () => {
    try {
      if (existsSync(file) && readFileSync(file, "utf8").trim() === String(pid)) rmSync(file);
    } catch { /* already gone */ }
  };
  process.on("exit", release);
  for (const signal of ["SIGINT", "SIGTERM"] as const) process.on(signal, () => { release(); process.exit(0); });
}

// Sim Hours refused a poll because 4 are already waiting for this endpoint (not a network fault).
export function isTooManyPolls(message: string): boolean {
  return /relay_too_many_polls|at most 4 long-polls/.test(message);
}

export function itemLag(item: Item, nowMs: number): number | null {
  const sent = typeof item.sent_at === "string" ? Date.parse(item.sent_at) : NaN;
  return Number.isFinite(sent) ? nowMs - sent : null;
}

export type RelayOptions = {
  url: string;
  key: string;
  dataDir: string;
  handlers: RelayHandlers;
  pollers?: number; // how many inbox polls run at once (the relay allows at most 4)
  waitSeconds?: number; // how long one poll waits for an item (0-25)
  // Called when reconnecting has failed this many times in a row (P115, G96): in graded Halden
  // attempt 2 the relay kept failing to reconnect after the internet was back, and only a fresh
  // process worked. Under the supervisor (npm run relay:auto) the process then restarts itself.
  onLost?: () => void;
  lostAfter?: number;
};

// Connects and runs the loop until stop() is called.
export async function startRelay(options: RelayOptions): Promise<{ stop: () => Promise<void> }> {
  mkdirSync(options.dataDir, { recursive: true });
  const open = async (): Promise<Client> => {
    const c = new Client({ name: "verified-delivery-harness", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(new URL(options.url), {
      requestInit: { headers: { authorization: `Bearer ${options.key}` } },
    });
    await c.connect(transport);
    return c;
  };
  // G107: during the Sim Hours outage the first connect answered 502, the error was not caught, and
  // the relay crashed on every start (and once with a Windows assertion). Now the first connect is
  // tried again with growing waits until Sim Hours answers; the live apps keep running meanwhile.
  let first: Client | undefined;
  for (let attempt = 1; !first; attempt++) {
    try {
      first = await open();
    } catch (error) {
      const message = String((error as Error)?.message ?? error);
      const wait = retryAfterMs(message) ?? backoffMs(attempt);
      console.error(`relay: Sim Hours did not answer the connection (${shortError(message)}); trying again in ${Math.round(wait / 1000)} s`);
      await new Promise((r) => setTimeout(r, wait));
    }
  }
  let client: Client = first;

  // Keep the relay's own tool list, so we can read the exact schemas it uses.
  const listed = await client.listTools();
  writeFileSync(join(options.dataDir, "relay-tools.json"), JSON.stringify(listed, null, 2));

  // After several failures in a row (the internet dropped, the session was lost), a fresh
  // connection is opened, so the relay recovers by itself (G79). One reconnection at a time.
  let failuresInARow = 0;
  let reconnecting: Promise<void> | null = null;
  let reconnectFailures = 0;
  const reconnect = (): Promise<void> => {
    reconnecting ??= (async () => {
      try {
        const fresh = await open();
        const old = client;
        client = fresh;
        failuresInARow = 0;
        reconnectFailures = 0;
        console.log("relay: reconnected to Sim Hours");
        await old.close().catch(() => {});
      } catch (error) {
        reconnectFailures++;
        console.error(`relay: reconnecting failed (${shortError((error as Error).message)}); trying again shortly`);
        if (options.onLost && reconnectFailures >= (options.lostAfter ?? 6)) {
          console.error(`relay: ${reconnectFailures} reconnections failed in a row; restarting the relay process (P115)`);
          options.onLost();
        }
      } finally {
        reconnecting = null;
      }
    })();
    return reconnecting;
  };

  const call = async (name: string, args: Obj): Promise<Obj> => {
    const result = (await client.callTool({ name, arguments: args }, undefined, { timeout: CALL_TIMEOUT_MS })) as { structuredContent?: Obj; content?: { text?: string }[]; isError?: boolean };
    const text = result.content?.map((c) => c.text ?? "").join("") ?? "";
    if (result.isError) throw new Error(`${name}: ${text}`);
    return result.structuredContent ?? (text ? (JSON.parse(text) as Obj) : {});
  };

  // Replies already sent, by message_id: an item offered again gets the same reply.
  // An item offered again while its first copy is still being handled waits for that same work.
  const replied = new Map<string, Promise<ReplyBody>>();
  let running = true;
  // Event-loop stall: a timer that should fire every 500 ms; any extra delay is time this process
  // could not run (a long synchronous step). The longest since the last item is logged with it.
  let stallMs = 0;
  let tick = Date.now();
  const stallTimer = setInterval(() => {
    const now = Date.now();
    stallMs = Math.max(stallMs, now - tick - 500);
    tick = now;
  }, 500);
  stallTimer.unref();
  let inFlight = 0;
  const MAX_IN_FLIGHT = 32;

  async function respond(item: Item, messageId: string): Promise<void> {
    try {
      let reply = replied.get(messageId);
      if (!reply) {
        reply = handleItem(item, options.handlers);
        replied.set(messageId, reply);
      }
      const body = await reply;
      // A failed send is tried again for up to about 60 s (P112, G95): in graded Halden attempt 2,
      // six handled tickets were lost because one "fetch failed" dropped their answers.
      let sent: Obj | undefined;
      for (let tries = 1; ; tries++) {
        try {
          sent = await call("endpoint_reply", { message_id: messageId, ...body });
          break;
        } catch (error) {
          if (tries >= 8 || !running) throw error;
          console.error(`relay: reply to ${messageId} failed (${(error as Error).message}); sending it again (${tries}/7)`);
          await new Promise((r) => setTimeout(r, Math.min(2000 * tries, 10_000)));
        }
      }
      appendFileSync(join(options.dataDir, "relay-items.jsonl"), JSON.stringify({ at: new Date().toISOString(), reply_to: messageId, reply: body, sent }) + "\n");
      // One line per item in the terminal. Field names only, never values (they may hold tokens).
      const fields = obj(item.delivery) ? Object.keys(obj(item.delivery)!).join(",") : String(item.delivery);
      const outcome = "error" in body ? `error ${body.error.code}` : "ok";
      console.log(`item ${item.kind}${item.tool ? ` ${String(item.tool)}` : ""} -> ${outcome}, reply ${String(sent.status)} (delivery fields: ${fields})`);
    } catch (error) {
      console.error(`relay: reply to ${messageId} failed: ${(error as Error).message}`);
    }
  }

  let tooManySince: number | null = null;
  let lastTooManyNote = 0;

  async function poll(): Promise<void> {
    while (running) {
      try {
        const next = await call("endpoint_inbox_next", { wait_s: options.waitSeconds ?? 5 });
        failuresInARow = 0;
        if (tooManySince !== null) { console.log("relay: polling normally again"); tooManySince = null; }
        const item = obj(next.item);
        if (!item) continue;
        const lag = itemLag(item, Date.now());
        const stall = stallMs;
        stallMs = 0;
        appendFileSync(join(options.dataDir, "relay-items.jsonl"), JSON.stringify({ at: new Date().toISOString(), lag_ms: lag, loop_stall_ms: stall, item }) + "\n");
        if (lag !== null && lag > 20_000) {
          console.log(`relay: item ${String(item.message_id)} taken ${Math.round(lag / 1000)} s after Sim Hours sent it (longest stall here: ${Math.round(stall / 1000)} s; see G67)`);
        }
        const messageId = String(item.message_id);
        await call("endpoint_inbox_ack", { message_id: messageId });
        // The item is handled in the background, so a slow delivery (a model call can take most
        // of the deadline) does not stop this poller from taking the next item of a burst.
        while (inFlight >= MAX_IN_FLIGHT) await new Promise((r) => setTimeout(r, 50));
        inFlight++;
        void respond(item, messageId).finally(() => inFlight--);
      } catch (error) {
        if (!running) return;
        const message = (error as Error).message;
        // Sim Hours allows 4 waiting polls per endpoint. "relay_too_many_polls" is not a broken
        // connection: the slots are taken, usually by another relay still running for this endpoint
        // (practice run 8: reconnecting here only left more polls open). Wait longer than one poll
        // (5 s) and say so plainly, once every 30 s (P100, G85).
        if (isTooManyPolls(message)) {
          tooManySince ??= Date.now();
          if (Date.now() - lastTooManyNote > 30_000) {
            lastTooManyNote = Date.now();
            console.error(`relay: Sim Hours says 4 polls are already waiting for this endpoint (for ${Math.round((Date.now() - tooManySince) / 1000)} s). Is another relay still running? Close it (Ctrl+C), or run: Stop-Process -Name node, then start one relay. Waiting…`);
          }
          await new Promise((r) => setTimeout(r, 6000 + Math.random() * 3000));
          continue;
        }
        tooManySince = null;
        failuresInARow++;
        // P128: Sim Hours asked harnesses to back off on errors (19 Dec update): a growing wait with a
        // little randomness (1, 2, 4, 8 ... up to 30 s), or the Retry-After it sends. The fixed 2 s pause
        // used before was one of the "instant retry loops" that added load during the outage.
        const wait = retryAfterMs(message) ?? backoffMs(failuresInARow);
        console.error(`relay: ${shortError(message)}; trying again in ${Math.round(wait / 1000)} s`);
        if (failuresInARow >= 3) await reconnect();
        await new Promise((r) => setTimeout(r, wait));
      }
    }
  }

  // 4 polls of 5 s each (G76): in practice run 5 items were taken up to about 6 s after they were
  // sent (beyond the laptop's clock offset), so a 5 s health check and a 10 s submit_order expired.
  // 4 pollers x 12 polls a minute = 48 polls a minute, inside the relay's 4-at-once and 600-a-minute limits.
  const loops = Array.from({ length: Math.min(options.pollers ?? 4, 4) }, (_, i) => new Promise<void>((r) => setTimeout(r, i * 1250)).then(poll));
  return {
    stop: async () => {
      running = false;
      clearInterval(stallTimer);
      await client.close().catch(() => {});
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
  // Only one relay per runtime folder (P102, G88): practice run 9 released a correct build, but an
  // older relay still running answered the deliveries with the app it had in memory, and the run
  // scored the old app's 89.
  const other = otherRelayRunning(dataDir, process.pid);
  if (other) {
    console.error(`Another relay is already running (process ${other}). Two relays split Sim Hours' work between them, and the older one answers with its own app. Stop it first (Ctrl+C in its window, or: Stop-Process -Id ${other}), then start this one again.`);
    process.exit(1);
  }
  claimRelayLock(dataDir, process.pid);
  const harness = await startHarness({ dataDir });
  const { tools, store } = harness;
  console.log("relay: connecting to Sim Hours…");
  await startRelay({
    url: process.env.SIMHOURS_RELAY_URL ?? "https://simhours.10academy.org/api/mcp/relay",
    key,
    dataDir,
    // Only under the supervisor (scripts/relay-forever.ts sets RELAY_SUPERVISED): stop the apps, then
    // exit with 75 so the supervisor starts a fresh relay, which restarts the live apps (P115).
    ...(process.env.RELAY_SUPERVISED === "1" ? { onLost: () => { harness.stop(); setTimeout(() => process.exit(75), 1500); } } : {}),
    handlers: {
      tools,
      onWebhook: harness.onWebhook,
      onProbe: async () => ({ ok: true, live: Object.fromEntries([...store.live].map(([p, v]) => [p, v.version])) }),
    },
  });
  console.log("relay connected; waiting for items");
  harness.resumeInterrupted();
}

// P128 (Sim Hours' advice, 19 Dec 2026): world and relay calls give up after about 30 s and are
// tried again, instead of waiting minutes on one call (the SDK's own default is 60 s).
export const CALL_TIMEOUT_MS = 30_000;

// A growing wait after the n-th failure in a row: 1, 2, 4, 8, 16, then 30 s, plus up to 1 s of
// randomness so many harnesses do not retry at the same moment.
export function backoffMs(failures: number, random: () => number = Math.random): number {
  return Math.min(1000 * 2 ** Math.max(0, failures - 1), 30_000) + Math.floor(random() * 1000);
}

// The wait Sim Hours asks for in a Retry-After header, when an error message carries one (at most 2 min).
export function retryAfterMs(message: string): number | null {
  const m = /retry-after["'\s:=]+(\d+)/i.exec(message);
  return m ? Math.min(Number(m[1]), 120) * 1000 : null;
}

// One readable line for an error: an nginx error page becomes its title ("502 Bad Gateway"), so the
// log no longer prints whole HTML pages, which overwrote each other on Windows during the outage.
export function shortError(message: string): string {
  const title = /<title>([^<]+)<\/title>/i.exec(message);
  const flat = message.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (title) return `${flat.split(" Error POSTing")[0].split(":")[0]}: ${title[1].trim()}`.replace(/^: /, "");
  return flat.slice(0, 160);
}
