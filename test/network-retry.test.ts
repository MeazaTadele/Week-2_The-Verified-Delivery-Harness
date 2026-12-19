// A brief network drop no longer fails an order (G79: practice run 6 failed on one "fetch failed").
import { test } from "node:test";
import assert from "node:assert/strict";
import { chain, isNetworkError } from "../src/llm.ts";
import { withNetworkRetry, WorldError } from "../src/world-client.ts";

const dropped = () => Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNRESET" } });

test("a network failure is told apart from an answer", () => {
  assert.equal(isNetworkError(dropped()), true);
  assert.equal(isNetworkError(new Error("400 Bad Request: invalid schema")), false);
});

test("world calls are tried again after a dropped connection, but not after a world's own error", async () => {
  let n = 0;
  assert.equal(await withNetworkRetry(async () => { if (++n < 3) throw dropped(); return "ok"; }, [10, 10, 10]), "ok");
  assert.equal(n, 3);
  let m = 0;
  await assert.rejects(withNetworkRetry(async () => { m++; throw new WorldError("ask_person: unknown persona"); }, [10, 10]), /unknown persona/);
  assert.equal(m, 1);
});

test("when every model fails because the network is down, the chain is tried again (after 5 s)", async () => {
  let calls = 0;
  const usage = { input_tokens: 1, output_tokens: 1 };
  const c = chain([
    { name: "a", chat: async () => { calls++; if (calls <= 2) throw dropped(); return { text: "hello", usage }; } },
    { name: "b", chat: async () => { calls++; throw dropped(); } },
  ]);
  const started = Date.now();
  const reply = await c([{ role: "user", content: "hi" }]);
  assert.equal(reply.text, "hello");
  assert.ok(Date.now() - started >= 4_900);
});

test("a too-many-polls refusal is told apart from a broken connection (P100, G85)", async () => {
  const { isTooManyPolls } = await import("../src/relay.ts");
  assert.ok(isTooManyPolls('endpoint_inbox_next: {"error": {"code": "relay_too_many_polls", "message": "at most 4 long-polls at once per endpoint"}}'));
  assert.ok(!isTooManyPolls("MCP error -32000: Connection closed"));
  assert.ok(!isTooManyPolls("fetch failed"));
});

test("a second relay sees the first one's lock; a stale lock does not count (P102, G88)", async () => {
  const { otherRelayRunning, claimRelayLock } = await import("../src/relay.ts");
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { join } = await import("node:path");
  const dir = mkdtempSync(join(tmpdir(), "lock-"));
  assert.equal(otherRelayRunning(dir, 999999), null); // no lock yet
  claimRelayLock(dir, process.pid);
  assert.equal(otherRelayRunning(dir, process.pid), null); // its own lock
  assert.equal(otherRelayRunning(dir, 1), process.pid); // another process sees it
  writeFileSync(join(dir, "relay.lock"), "2147483646"); // a process that does not exist
  assert.equal(otherRelayRunning(dir, process.pid), null);
});

test("Sim Hours' busy answers are tried again (P130: the 19 Dec rehearsal failed on 'MCP error 0')", async () => {
  for (const text of ["MCP error 0: ", "Streamable HTTP error: Error POSTing to endpoint: {\"error\": {\"code\": \"service_unavailable\", \"message\": \"server is busy; retry shortly\"}}", "{\"error\": {\"code\": \"internal\", \"message\": \"the relay failed; try again\"}}"]) {
    let n = 0;
    assert.equal(await withNetworkRetry(async () => { if (++n < 2) throw new Error(text); return "ok"; }, [10, 10]), "ok", text);
  }
});

test("world calls keep trying for about 2.5 min, longer than Sim Hours' slow stretches (P133, G116)", async () => {
  const { WORLD_RETRY_PAUSES } = await import("../src/world-client.ts");
  const total = WORLD_RETRY_PAUSES.reduce((a, b) => a + b, 0);
  assert.ok(total >= 150_000, `only ${total} ms`);
  assert.ok(Math.max(...WORLD_RETRY_PAUSES) <= 30_000); // no single wait longer than 30 s
});
