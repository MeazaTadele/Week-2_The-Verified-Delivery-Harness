// What the front door remembers: orders, the first answer to every delivery,
// the live version of each product, and the webhook-ids already seen.
//
// Everything is kept in memory and also written to JSON files in the data folder,
// so a restart of the laptop in the middle of a run does not forget anything.
// The data folder (runtime/ by default) is not committed: orders hold the world's tokens.

import { mkdirSync, readFileSync, writeFileSync, appendFileSync, existsSync, renameSync } from "node:fs";
import { join } from "node:path";

export type OrderState = "queued" | "discovering" | "building" | "testing" | "deploying" | "live" | "failed";

export type Order = {
  order_id: string;
  run_id: string;
  kind: "new_product" | "change";
  product_id: string;
  client_name: string;
  request_text: string;
  world: Record<string, unknown>; // mcp_url, factory_token, app_token, expires_at, and fields the brief leaves out
  virtual_now: string;
  model_gateway?: Record<string, unknown>;
  received_at: string; // our clock, ISO time
  state: OrderState;
  stage: string;
  note: string;
  release: Record<string, unknown> | null;
};

export type DeliveryResult = {
  request_id: string;
  status: "handled" | "deferred" | "rejected";
  served_by_version: string | null;
  summary: string;
};

export type DeliveryRecord = {
  product_id: string;
  run_id: string | null;
  kind: string;
  virtual_now: string;
  received_at: string;
  answered_at: string;
  result: DeliveryResult;
};

export type LiveVersion = { version: string; url: string };

const SEEN_ID_MEMORY_SECONDS = 15 * 60; // longer than the 300 s a timestamp may be off

export class Store {
  readonly dir: string;
  orders = new Map<string, Order>();
  deliveries = new Map<string, DeliveryRecord>(); // by request_id
  live = new Map<string, LiveVersion>(); // by product_id
  seenWebhookIds = new Map<string, number>(); // webhook-id -> when seen (Unix seconds)

  constructor(dir: string) {
    this.dir = dir;
    mkdirSync(dir, { recursive: true });
    for (const o of this.load<Order[]>("orders.json", [])) this.orders.set(o.order_id, o);
    for (const [id, d] of this.load<[string, DeliveryRecord][]>("deliveries.json", [])) this.deliveries.set(id, d);
    for (const [id, v] of this.load<[string, LiveVersion][]>("live.json", [])) this.live.set(id, v);
  }

  saveOrder(order: Order): void {
    this.orders.set(order.order_id, order);
    this.save("orders.json", [...this.orders.values()]);
  }

  saveDelivery(requestId: string, record: DeliveryRecord): void {
    this.deliveries.set(requestId, record);
    this.save("deliveries.json", [...this.deliveries.entries()]);
    // Also one line per delivery, in the order they were answered: the raw material for deliveries/.
    appendFileSync(
      join(this.dir, "deliveries.log.jsonl"),
      JSON.stringify({ request_id: requestId, final: true, ...record }) + "\n",
    );
  }

  // An answer that is not final (no live version, or the app failed): logged, not kept as the result.
  logAttempt(requestId: string, record: DeliveryRecord): void {
    appendFileSync(
      join(this.dir, "deliveries.log.jsonl"),
      JSON.stringify({ request_id: requestId, final: false, ...record }) + "\n",
    );
  }

  clearLive(productId: string): void {
    this.live.delete(productId);
    this.save("live.json", [...this.live.entries()]);
  }

  setLive(productId: string, version: LiveVersion): void {
    this.live.set(productId, version);
    this.save("live.json", [...this.live.entries()]);
  }

  // True the first time an id is seen, false if it was seen before.
  rememberWebhookId(id: string, nowSeconds: number): boolean {
    for (const [old, at] of this.seenWebhookIds) {
      if (nowSeconds - at > SEEN_ID_MEMORY_SECONDS) this.seenWebhookIds.delete(old);
    }
    if (this.seenWebhookIds.has(id)) return false;
    this.seenWebhookIds.set(id, nowSeconds);
    return true;
  }

  private load<T>(file: string, empty: T): T {
    const path = join(this.dir, file);
    return existsSync(path) ? (JSON.parse(readFileSync(path, "utf8")) as T) : empty;
  }

  // Write to a temporary file, then rename: a crash mid-write never leaves half a file.
  private save(file: string, value: unknown): void {
    const path = join(this.dir, file);
    writeFileSync(path + ".tmp", JSON.stringify(value, null, 2));
    renameSync(path + ".tmp", path);
  }
}
