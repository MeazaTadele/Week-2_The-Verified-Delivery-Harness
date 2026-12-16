// The front door: the four tools of Factory contract v1 that Sim Hours calls.
//
//   describe      "who are you?"                      answer within 5 s
//   submit_order  "build this" or "change this"       answer within 10 s, work in the background
//   order_status  "how is my order going?"            answer within 5 s
//   deliver       "here is a live request"            pass it to the live version within the deadline
//
// Rules from the brief: the same order_id twice is one order; the same request_id twice
// returns the first result and changes nothing.

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { Store, Order, DeliveryResult, DeliveryRecord } from "./store.ts";
import type { Traffic } from "./traffic.ts";

export type FrontDoorConfig = {
  name: string;
  version: string;
  repoUrl: string;
  harnesses: string[]; // coding harnesses the stage table uses (none chosen yet)
  models: string[]; // models the stage table uses (none chosen yet)
  deliverDeadlineSeconds: number; // 60 unless the scenario says otherwise
  // Called after a new order is saved. The harness pipeline (discovery, build, ...) hooks in here.
  onOrder: (order: Order) => void;
  // Counts deliveries in progress per version, so a switch can let the old version finish them.
  traffic: Traffic;
  log?: (message: string) => void;
};

// Seconds kept back from the deadline so our answer reaches Sim Hours in time.
const DEADLINE_MARGIN_SECONDS = 5;

// Tool answers go back both as text and as structured data.
function answer(data: Record<string, unknown>) {
  return { content: [{ type: "text" as const, text: JSON.stringify(data) }], structuredContent: data };
}
function failure(message: string) {
  return { content: [{ type: "text" as const, text: message }], isError: true };
}

// A tool's answer: data on success, or an error message.
export type ToolOutcome = { ok: true; data: Record<string, unknown> } | { ok: false; error: string };
export type FrontDoorTool = {
  description: string;
  inputSchema: z.ZodRawShape;
  run: (args: Record<string, unknown>) => Promise<ToolOutcome>;
};

// The contract allows a summary of at most 2,000 characters.
const MAX_SUMMARY = 2000;

export function createFrontDoor(store: Store, config: FrontDoorConfig) {
  // A request_id can arrive a second time while the first call is still being worked on.
  // Both callers then wait for the same work, so the request is acted on only once.
  const inFlight = new Map<string, Promise<DeliveryResult>>();
  // The contract's optional output fields are strings: a field with no value is left out,
  // never sent as null (Check contract failed order_status and deliver on null, 15 Dec 2026).
  const ok = (data: Record<string, unknown>): ToolOutcome => ({
    ok: true,
    data: Object.fromEntries(Object.entries(data).filter(([, value]) => value !== null && value !== undefined)),
  });
  // The answer to an order. The same function gives the first answer and every repeat,
  // so a repeated order_id gets exactly the first answer (Check contract rule "idempotent").
  const orderAnswer = (product_id: string) => ({ accepted: true, product_id, message: "Order accepted." });

  // The four tools as plain functions. The HTTPS server (buildServer below) and the relay
  // loop (relay.ts, decision D15) both call these, so both transports behave the same way.
  const tools: Record<string, FrontDoorTool> = {
    describe: {
      description: "Who this harness is: contract version, name, version, repository, harnesses and models.",
      inputSchema: {},
      run: async () =>
        ok({
          contract_version: "1",
          name: config.name,
          version: config.version,
          repo_url: config.repoUrl,
          harnesses: config.harnesses,
          models: config.models,
        }),
    },

    submit_order: {
      description: "Place an order for a new product or a change. Answers at once; the work happens in the background.",
      inputSchema: {
        order_id: z.string(),
        run_id: z.string(),
        kind: z.enum(["new_product", "change"]),
        // Optional fields may also arrive as null; both mean "not given".
        product_id: z.string().nullish(),
        client_name: z.string(),
        request_text: z.string(),
        // looseObject keeps every world field (tokens, webhook secrets, expires_at).
        world: z.looseObject({ mcp_url: z.string() }),
        virtual_now: z.string(),
        model_gateway: z.looseObject({}).nullish(),
      },
      run: async (args) => {
        const input = args as {
          order_id: string; run_id: string; kind: "new_product" | "change"; product_id?: string | null;
          client_name: string; request_text: string; world: Order["world"]; virtual_now: string; model_gateway?: Record<string, unknown> | null;
        };
        // The same order_id again IN THE SAME RUN (for example Sim Hours' retry): the first answer,
        // nothing new. A new run may reuse an order id (practice run 2 sent "check-order-1" again,
        // 16 Dec): that is a new order, and it replaces the old run's record (P67).
        const existing = store.orders.get(input.order_id);
        if (existing && existing.run_id === input.run_id) {
          config.log?.(`order ${input.order_id}: repeated in run ${input.run_id}; answered with its status, nothing new started`);
          return ok(orderAnswer(existing.product_id));
        }
        if (existing) config.log?.(`order ${input.order_id}: seen before in run ${existing.run_id}; run ${input.run_id} is new, so this is a new order`);
        if (input.kind === "change" && !input.product_id) return { ok: false, error: "A change order needs a product_id." };

        const order: Order = {
          order_id: input.order_id,
          run_id: input.run_id,
          kind: input.kind,
          product_id: input.product_id ?? `product-${input.order_id}`,
          client_name: input.client_name,
          request_text: input.request_text,
          world: input.world,
          virtual_now: input.virtual_now,
          model_gateway: input.model_gateway ?? undefined,
          received_at: new Date().toISOString(),
          state: "queued",
          stage: "received",
          note: "Order received.",
          release: null,
        };
        store.saveOrder(order);
        // Start the work after answering, so Sim Hours gets its answer within 10 s.
        setImmediate(() => config.onOrder(order));
        return ok(orderAnswer(order.product_id));
      },
    },

    order_status: {
      description: "Where an order stands.",
      inputSchema: { order_id: z.string() },
      run: async (args) => {
        const order = store.orders.get(String(args.order_id));
        if (!order) return { ok: false, error: `No order with id ${String(args.order_id)}.` };
        // release is a version string such as "1.0.0", never an object (contract).
        return ok({ state: order.state, stage: order.stage, note: order.note, release: order.release });
      },
    },

    deliver: {
      description: "A live request for a product. Passed to the product's live version.",
      inputSchema: {
        product_id: z.string(),
        request_id: z.string(),
        kind: z.string(),
        virtual_now: z.string(),
        payload: z.unknown(),
      },
      run: async (args) => {
        const input = args as { product_id: string; request_id: string; kind: string; virtual_now: string; payload?: unknown };
        // Seen before in THIS run and finished: return the first result, change nothing.
        // Sim Hours reuses request ids such as "CK-1" and "schedule-1" in every run of a scenario,
        // so an answer from an earlier run must never be replayed (P103, G89: practice runs 7 and 9
        // were scored on run 4's stored answers, and the new apps were never asked).
        const run = currentRunOf(input.product_id);
        const done = store.deliveries.get(input.request_id);
        if (done && done.run_id === run) return ok(done.result);

        // Seen before and still being worked on: wait for that same work.
        let work = inFlight.get(input.request_id);
        if (!work) {
          work = handleDelivery(input);
          inFlight.set(input.request_id, work);
        }
        try {
          return ok(await work);
        } finally {
          inFlight.delete(input.request_id);
        }
      },
    },
  };

  // The run of the product's latest order: deliveries belong to the run that is going on now.
  function currentRunOf(productId: string): string | null {
    const orders = [...store.orders.values()].filter((o) => o.product_id === productId);
    orders.sort((a, b) => String(a.received_at ?? "").localeCompare(String(b.received_at ?? "")));
    return orders.at(-1)?.run_id ?? null;
  }

  // Built fresh for every HTTP request (stateless mode); the store is what lasts.
  function buildServer(): McpServer {
    const server = new McpServer({ name: config.name, version: config.version });
    for (const [name, tool] of Object.entries(tools)) {
      server.registerTool(name, { description: tool.description, inputSchema: tool.inputSchema }, async (args: Record<string, unknown>) => {
        const outcome = await tool.run(args ?? {});
        return outcome.ok ? answer(outcome.data) : failure(outcome.error);
      });
    }
    return server;
  }

  async function handleDelivery(input: {
    product_id: string;
    request_id: string;
    kind: string;
    virtual_now: string;
    payload?: unknown;
  }): Promise<DeliveryResult> {
    const receivedAt = new Date().toISOString();
    const live = store.live.get(input.product_id);
    let result: DeliveryResult;
    // Final means the app gave an answer. Only a final answer is kept as "the first result".
    // If there was no live version, or the app failed or was too slow, the answer is not kept,
    // so Sim Hours' retry with the same request_id gets a fresh try. (Choice to confirm with Meaza.)
    let final: boolean;

    if (!live) {
      result = {
        request_id: input.request_id,
        status: "rejected",
        served_by_version: null,
        summary: `No live version of product ${input.product_id}.`,
      };
      final = false;
    } else {
      // The live version is read once, here. If a switch happens while this delivery is
      // being worked on, it still finishes on the version it started on.
      const done = config.traffic.begin(input.product_id, live.version);
      try {
        ({ result, final } = await forwardToVersion(live.url, live.version, input));
      } finally {
        done();
      }
    }

    const record: DeliveryRecord = {
      product_id: input.product_id,
      run_id: currentRunOf(input.product_id),
      kind: input.kind,
      virtual_now: input.virtual_now,
      received_at: receivedAt,
      answered_at: new Date().toISOString(),
      result,
    };
    if (final) store.saveDelivery(input.request_id, record);
    else store.logAttempt(input.request_id, record);
    return result;
  }

  // PROVISIONAL: how the front door talks to a running app version. The tutors will publish
  // the app's webhooks and health checks; until then the app is assumed to take
  // POST {url}/deliver with the delivery as JSON and answer with status and summary.
  async function forwardToVersion(
    url: string,
    version: string,
    input: { request_id: string; kind: string; virtual_now: string; payload?: unknown; product_id: string },
  ): Promise<{ result: DeliveryResult; final: boolean }> {
    const timeoutMs = (config.deliverDeadlineSeconds - DEADLINE_MARGIN_SECONDS) * 1000;
    try {
      const response = await fetch(`${url}/deliver`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!response.ok) throw new Error(`app answered HTTP ${response.status}`);
      const body = (await response.json()) as { status?: string; summary?: string };
      const status = body.status === "handled" || body.status === "deferred" ? body.status : "rejected";
      const result: DeliveryResult = {
        request_id: input.request_id,
        status,
        served_by_version: version,
        summary: (body.summary ?? "").slice(0, MAX_SUMMARY),
      };
      return { result, final: true };
    } catch (error) {
      const result: DeliveryResult = {
        request_id: input.request_id,
        status: "rejected",
        served_by_version: version,
        summary: `The app did not answer in time or failed: ${(error as Error).message}`,
      };
      return { result, final: false };
    }
  }

  return { buildServer, tools };
}
