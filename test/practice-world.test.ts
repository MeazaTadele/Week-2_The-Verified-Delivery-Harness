import { test, after } from "node:test";
import assert from "node:assert/strict";
import { startPracticeWorld } from "../src/practice-world/world.ts";
import { copperleaf } from "../src/practice-world/scenario.ts";
import { connectWorld, WorldError } from "../src/world-client.ts";

const PORT = 18795;
const URL_ = `http://localhost:${PORT}/mcp`;
const world = startPracticeWorld({ port: PORT, factoryToken: "factory-test", appToken: "app-test", scenario: copperleaf, virtualNow: "2026-12-14T09:00:00Z" });
after(() => world.close());

const seed = (copy: string, data: unknown) =>
  fetch(`http://localhost:${PORT}/admin/seed?copy=${copy}`, { method: "POST", body: JSON.stringify(data) });
const actions = (copy: string) => fetch(`http://localhost:${PORT}/admin/actions?copy=${copy}`).then((r) => r.json());

test("the factory token reaches the practice copy and the people", async () => {
  const w = await connectWorld(URL_, "factory-test");
  const view = (await w.call("view")) as { people: { persona_id: string }[] };
  assert.deepEqual(view.people.map((p) => p.persona_id), ["lena", "omar"]);
  const a = (await w.call("ask_person", { persona_id: "lena", question: "What is the approval limit?" })) as { answer: string };
  assert.match(a.answer, /\$50/);
  const names = (await w.tools()).map((t) => t.name);
  assert.ok(names.includes("ask_person") && names.includes("practice_reset"));
  await w.close();
});

test("the app token reaches the live copy, without the factory's tools", async () => {
  const w = await connectWorld(URL_, "app-test");
  const names = (await w.tools()).map((t) => t.name);
  assert.ok(!names.includes("ask_person"));
  assert.ok(names.includes("payments_refund"));
  await w.close();
});

test("a refund with the same idempotency key happens once, and never above what was paid", async () => {
  await seed("live", { orders: [{ order_id: "o1", customer_email: "a@x", delivered_on: "2026-12-10", lines: [{ line_id: "l1", item: "Atlas", price_paid: 30, refunded: 0 }] }] });
  const w = await connectWorld(URL_, "app-test");
  const args = { order_id: "o1", line_id: "l1", amount: 30, idempotency_key: "t1:l1:refund" };
  await w.call("payments_refund", args);
  await w.call("payments_refund", args);
  await assert.rejects(w.call("payments_refund", { ...args, idempotency_key: "other" }), WorldError);
  const refunds = (await actions("live")).filter((a: { tool: string }) => a.tool === "payments_refund");
  assert.equal(refunds.length, 1);
  await w.close();
});

test("an unknown token is refused", async () => {
  await assert.rejects(connectWorld(URL_, "nobody"));
});
