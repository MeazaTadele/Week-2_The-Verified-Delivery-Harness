// P113: the people list is found whatever the exact shape of view's answer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { normaliseView } from "../src/discovery.ts";

const rosa = { id: "rosa", display_name: "Rosa", role: "Head of ops" };
test("people under people, personas, one level down, or as JSON text", () => {
  for (const raw of [{ brief: "b", people: [rosa] }, { personas: [rosa] }, { view: { brief: "b", people: [rosa] } }, JSON.stringify({ people: [rosa] }), { scenario: { cast: [rosa] } }]) {
    assert.deepEqual(normaliseView(raw).people?.map((p) => p.id), ["rosa"], JSON.stringify(raw));
  }
  assert.deepEqual(normaliseView({ people: [{ persona_id: "lena" }] }).people?.map((p) => p.persona_id), ["lena"]);
  assert.deepEqual(normaliseView("plain text brief").people, []);
});
