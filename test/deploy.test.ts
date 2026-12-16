// Tests of the deploy manager: least access, health, and a blue-green switch that drops nothing.

import { fileURLToPath } from "node:url";
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { cpSync, existsSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startServer } from "../src/server.ts";
import { Deployer } from "../src/deploy.ts";
import { callTool } from "../scripts/call.ts";

const APP = fileURLToPath(new URL("./fixtures/sample-app", import.meta.url));
const SECRET = `whsec_${randomBytes(24).toString("base64")}`;
const PORT = 18790;
const work = mkdtempSync(join(tmpdir(), "deploy-"));

const { server, store, traffic } = startServer({
  secret: SECRET,
  port: PORT,
  dataDir: join(work, "data"),
  deliverDeadlineSeconds: 30,
  repoUrl: "https://example.test/harness",
  onOrder: () => {},
});
const deployer = new Deployer(store, traffic, { logsDir: join(work, "logs"), healthTimeoutMs: 10_000, drainTimeoutMs: 10_000 });

after(() => {
  deployer.stopAll();
  server.close();
});

const deliver = (requestId: string) =>
  callTool(`http://localhost:${PORT}/mcp`, SECRET, "deliver", {
    product_id: "p1",
    request_id: requestId,
    kind: "ticket.created",
    virtual_now: "t",
    payload: {},
  }).then((r) => r.structuredContent as { status: string; served_by_version: string; summary: string });

test("a version gets only the environment it is given", async () => {
  const v = await deployer.start("env-check", "v1", APP, { LABEL: "v1" });
  const all = (await (await fetch(`${v.url}/env`)).json()) as string[];
  // Windows adds these system names to every new process itself (C13). None of them holds a key.
  const WINDOWS_ADDS = new Set(["HOMEDRIVE", "HOMEPATH", "LOGONSERVER", "PATH", "SYSTEMDRIVE", "SYSTEMROOT", "TEMP", "TMP", "USERDOMAIN", "USERNAME", "USERPROFILE", "WINDIR"]);
  const keys = process.platform === "win32" ? all.filter((k) => !WINDOWS_ADDS.has(k.toUpperCase())) : all;
  assert.deepEqual(keys, ["APP_DATA_DIR", "LABEL", "NODE_ENV", "PORT"]);
  deployer.stop("env-check", "v1");
});

test("a version cannot read files outside its own folder", async () => {
  const secretFile = join(work, "hidden-check.json");
  writeFileSync(secretFile, "{}");
  const v = await deployer.start("perm-check", "v1", APP, { LABEL: "v1" });
  const outside = await (await fetch(`${v.url}/try-read?path=${encodeURIComponent(secretFile)}`)).text();
  const inside = await (await fetch(`${v.url}/try-read?path=${encodeURIComponent(join(APP, "package.json"))}`)).text();
  assert.equal(outside, "ERR_ACCESS_DENIED");
  assert.equal(inside, "read");
  deployer.stop("perm-check", "v1");
});

test("a version that never becomes healthy is not released, and the old one stays live", async () => {
  const broken = mkdtempSync(join(tmpdir(), "broken-app-"));
  writeFileSync(join(broken, "server.js"), "process.exit(1)");
  await deployer.release("p-broken", "v1", APP, { LABEL: "v1" });
  await assert.rejects(deployer.release("p-broken", "v2", broken, {}));
  assert.equal(store.live.get("p-broken")?.version, "v1");
  deployer.stop("p-broken", "v1");
});

test("blue-green switch: deliveries keep being answered, none dropped, old version drains then stops", async () => {
  await deployer.release("p1", "v1", APP, { LABEL: "v1", SLOW_MS: "800" });

  // Keep sending deliveries while v2 is released.
  const answers: Promise<{ status: string; served_by_version: string }>[] = [];
  let n = 0;
  const sender = setInterval(() => answers.push(deliver(`r-${n++}`)), 100);
  await new Promise((r) => setTimeout(r, 500));
  await deployer.release("p1", "v2", APP, { LABEL: "v2", SLOW_MS: "100" });
  await new Promise((r) => setTimeout(r, 700));
  clearInterval(sender);

  const results = await Promise.all(answers);
  assert.ok(results.length >= 10);
  assert.ok(results.every((r) => r.status === "handled"), "every delivery answered handled");
  assert.ok(results.some((r) => r.served_by_version === "v1"), "some served by the old version");
  assert.ok(results.some((r) => r.served_by_version === "v2"), "later ones served by the new version");
  // Once v2 serves, nothing goes back to v1.
  const firstV2 = results.findIndex((r) => r.served_by_version === "v2");
  assert.ok(results.slice(firstV2).every((r) => r.served_by_version === "v2"));

  // The old version is stopped once its deliveries are done.
  const deadline = Date.now() + 5000;
  while (deployer.isRunning("p1", "v1") && Date.now() < deadline) await new Promise((r) => setTimeout(r, 100));
  assert.equal(deployer.isRunning("p1", "v1"), false);
  assert.equal(store.live.get("p1")?.version, "v2");
});

test("two versions started from the same folder get separate data folders", async () => {
  const a = await deployer.start("p-data", "1.0.0", APP, { LABEL: "a" });
  const b = await deployer.start("p-data", "1.1.0", APP, { LABEL: "b" });
  const dirA = await (await fetch(`${a.url}/data-dir`)).text();
  const dirB = await (await fetch(`${b.url}/data-dir`)).text();
  assert.notEqual(dirA, dirB);
  assert.match(dirA, /1\.0\.0$/);
});

test("a test version can start with an empty data folder; a normal restart keeps its answers (G60)", async () => {
  const dir = join(work, "fresh-app");
  cpSync(APP, dir, { recursive: true });
  const first = await deployer.start("p-fresh", "1.0.0-try-1", dir, {});
  const marker = join(first.dataDir, "results.jsonl");
  writeFileSync(marker, '{"id":"request:from-an-earlier-run","result":{"status":"handled"}}\n');
  await deployer.stop("p-fresh", "1.0.0-try-1");

  const kept = await deployer.start("p-fresh", "1.0.0-try-1", dir, {});
  assert.equal(existsSync(marker), true);
  await deployer.stop("p-fresh", "1.0.0-try-1");

  const fresh = await deployer.start("p-fresh", "1.0.0-try-1", dir, {}, { freshData: true });
  assert.equal(fresh.dataDir, kept.dataDir);
  assert.equal(existsSync(marker), false);
  await deployer.stop("p-fresh", "1.0.0-try-1");
});
