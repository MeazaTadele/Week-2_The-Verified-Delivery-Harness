// A restart of the harness brings back the version that was live (G10, G40).
import { fileURLToPath } from "node:url";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Store } from "../src/store.ts";
import { Traffic } from "../src/traffic.ts";
import { Deployer } from "../src/deploy.ts";
import { restoreLive } from "../src/harness.ts";

const APP = fileURLToPath(new URL("./fixtures/sample-app", import.meta.url));
const data = mkdtempSync(join(tmpdir(), "restore-"));
cpSync(APP, join(data, "releases", "p1", "1.0.0"), { recursive: true, filter: (src) => !/[\\/]data$/.test(src) });

// The state a harness left behind: p1 1.0.0 live (at an address nobody serves now), and its order.
const before = new Store(data);
before.saveOrder({
  order_id: "o1", run_id: "r1", kind: "new_product", product_id: "p1", client_name: "c", request_text: "x",
  world: { mcp_url: "http://127.0.0.1:9/mcp", app_token: "t", expires_at: new Date(Date.now() + 3_600_000).toISOString() },
  virtual_now: "t", received_at: new Date().toISOString(), state: "live", stage: "", note: "", release: null,
});
before.setLive("p1", { version: "1.0.0", url: "http://127.0.0.1:9" });

const store = new Store(data); // a new harness process reading the same folder
const deployer = new Deployer(store, new Traffic(), { logsDir: join(data, "logs"), healthTimeoutMs: 10_000, drainTimeoutMs: 1000 });
after(() => deployer.stopAll());

test("the live version is started again, and traffic points at it", async () => {
  const logs: string[] = [];
  assert.deepEqual(await restoreLive(store, deployer, data, "http://127.0.0.1:9", (m) => logs.push(m)), ["p1 1.0.0"]);
  assert.equal(deployer.isRunning("p1", "1.0.0"), true);
  const live = store.live.get("p1")!;
  assert.notEqual(live.url, "http://127.0.0.1:9");
  assert.equal((await fetch(`${live.url}/health`)).ok, true);
  assert.match(logs[0], /p1 1\.0\.0 is live again/);
});

test("an order whose world has expired is not reconnected", async () => {
  const other = mkdtempSync(join(tmpdir(), "restore-old-"));
  cpSync(APP, join(other, "releases", "p2", "1.0.0"), { recursive: true, filter: (src) => !/[\\/]data$/.test(src) });
  const s = new Store(other);
  s.saveOrder({
    order_id: "o2", run_id: "r2", kind: "new_product", product_id: "p2", client_name: "c", request_text: "x",
    world: { mcp_url: "http://127.0.0.1:9/mcp", app_token: "t", expires_at: "2020-01-01T00:00:00Z" },
    virtual_now: "t", received_at: new Date().toISOString(), state: "live", stage: "", note: "", release: null,
  });
  s.setLive("p2", { version: "1.0.0", url: "http://127.0.0.1:9" });
  const d = new Deployer(s, new Traffic(), { logsDir: join(other, "logs"), healthTimeoutMs: 10_000, drainTimeoutMs: 1000 });
  assert.deepEqual(await restoreLive(s, d, other, "", () => {}), []);
});
