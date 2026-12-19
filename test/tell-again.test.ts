// P137: Sim Hours' "internal … try again" answer to mark_build_complete is sent again, not fatal.
import { test } from "node:test";
import assert from "node:assert/strict";
import { tellSimHours } from "../src/pipeline.ts";
import { WorldError, type WorldClient } from "../src/world-client.ts";

const order = { order_id: "o-1" } as never;
const config = { log: () => {} } as never;

test("mark_build_complete is sent again after Sim Hours answers 'internal: try again'", async () => {
  let calls = 0;
  const world = { call: async () => { calls++; if (calls < 3) throw new WorldError('mark_build_complete: {"error":{"code":"internal","message":"the call failed; try again or ask an operator"}}'); return { ok: true }; } } as unknown as WorldClient;
  await tellSimHours(world, config, order, true, "1.0.0", "abc", {}, [1, 1, 1]);
  assert.equal(calls, 3);
});

test("a real refusal of mark_build_complete is not sent again", async () => {
  let calls = 0;
  const world = { call: async () => { calls++; throw new WorldError("mark_build_complete: order o-1 is not yours"); } } as unknown as WorldClient;
  await assert.rejects(tellSimHours(world, config, order, true, "1.0.0", "abc", {}, [1, 1, 1]));
  assert.equal(calls, 1);
});
