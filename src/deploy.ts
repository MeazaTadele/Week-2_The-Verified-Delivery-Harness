// Runs released app versions and switches traffic between them (blue-green).
//
// Each version runs as its own Node process (decision D5) on its own port.
// It gets only the access its job needs:
//   - environment variables: built from nothing, only the ones the app is given
//     (so no harness keys, no model keys it does not use);
//   - files: Node's permission system lets it read only its own folder and write only
//     its own data folder (so it cannot read the hidden checks or the harness's .env);
//   - it may not start other programs.
//   - network: open (the app must reach the world's services). Not limited: see CLAIMS.md.
//
// The app contract (PROPOSAL until the tutors publish theirs): the app's folder has a
// package.json whose "main" is the file to start; the app listens on $PORT and serves
//   GET  /health   -> 200 when ready
//   POST /deliver  -> { status: "handled" | "deferred" | "rejected", summary }

import { spawn, type ChildProcess } from "node:child_process";
import { createServer } from "node:net";
import { appendFileSync, createWriteStream, mkdirSync, readFileSync, existsSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import type { Store } from "./store.ts";
import type { Traffic } from "./traffic.ts";

export type RunningVersion = {
  productId: string;
  version: string;
  dir: string;
  url: string;
  dataDir: string; // the version's own saved answers and world-call log
  child: ChildProcess;
};

export type DeployOptions = {
  logsDir: string; // where each version's output is written
  healthTimeoutMs: number; // how long a new version has to become healthy
  drainTimeoutMs: number; // how long an old version may take to finish its deliveries
};

export class Deployer {
  private running = new Map<string, RunningVersion>(); // "product/version" -> process
  private store: Store;
  private traffic: Traffic;
  private options: DeployOptions;

  constructor(store: Store, traffic: Traffic, options: DeployOptions) {
    this.store = store;
    this.traffic = traffic;
    this.options = options;
  }

  // Starts a version and waits until GET /health answers 200. Does not send it traffic yet.
  // freshData: start with an empty data folder. Used for test versions (G60): a new Sim Hours run of
  // the same order reuses the product's folders, and a test app must not answer a check from an
  // earlier run's saved answers. A live version is never started fresh: its answers must survive.
  async start(productId: string, version: string, appDir: string, appEnv: Record<string, string>, options: { freshData?: boolean } = {}): Promise<RunningVersion> {
    const dir = resolve(appDir);
    const main = readMain(dir);
    const port = await freePort();
    // Each version keeps its own saved answers. A new version built in the same folder must not
    // start with an older version's answers (found in the build trial: attempts 2 and 3 replayed
    // attempt 1's results). A restart of the same version keeps its answers.
    const dataDir = join(dir, "data", version.replace(/[^A-Za-z0-9._-]/g, "_"));
    if (options.freshData) rmSync(dataDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    mkdirSync(dataDir, { recursive: true });
    mkdirSync(this.options.logsDir, { recursive: true });

    const child = spawn(
      process.execPath, // the same Node that runs the harness
      ["--permission", `--allow-fs-read=${dir}`, `--allow-fs-write=${dataDir}`, join(dir, main)],
      {
        cwd: dir,
        env: { ...appEnv, PORT: String(port), APP_DATA_DIR: dataDir, NODE_ENV: "production" },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const log = createWriteStream(join(this.options.logsDir, `${productId}-${version}.log`), { flags: "a" });
    child.stdout?.pipe(log);
    child.stderr?.pipe(log);

    const running: RunningVersion = { productId, version, dir, url: `http://127.0.0.1:${port}`, dataDir, child };
    this.running.set(`${productId}/${version}`, running);

    if (!(await this.waitHealthy(running))) {
      await this.stop(productId, version);
      throw new Error(`version ${version} of ${productId} did not become healthy within ${this.options.healthTimeoutMs} ms`);
    }
    return running;
  }

  async isHealthy(url: string): Promise<boolean> {
    try {
      const response = await fetch(`${url}/health`, { signal: AbortSignal.timeout(2000) });
      return response.ok;
    } catch {
      return false;
    }
  }

  // The blue-green release:
  //   1. start the new version beside the old one;
  //   2. when it is healthy, point traffic at it (one step: the live entry changes);
  //   3. let the old version finish the deliveries it already has, then stop it.
  // If the new version never becomes healthy, the old one stays live and nothing changes.
  async release(productId: string, version: string, appDir: string, appEnv: Record<string, string>): Promise<RunningVersion> {
    const previous = this.store.live.get(productId);
    const fresh = await this.start(productId, version, appDir, appEnv);
    this.store.setLive(productId, { version, url: fresh.url });

    if (previous && previous.version !== version) {
      // Not awaited by the caller's traffic: the switch has already happened.
      void this.retire(productId, previous.version);
    }
    return fresh;
  }

  // Waits for an old version to finish its deliveries, then stops it.
  async retire(productId: string, version: string): Promise<boolean> {
    const drained = await this.traffic.drained(productId, version, this.options.drainTimeoutMs);
    const old = this.running.get(`${productId}/${version}`);
    await this.stop(productId, version);
    if (old) this.handOver(productId, old.dataDir);
    return drained;
  }

  // Deliveries the old version was still retrying after an outage (G70) are passed to the live
  // version, which picks them up within 5 s (G16). Without this, a switch lost them.
  handOver(productId: string, oldDataDir: string): number {
    const file = join(oldDataDir, "pending.jsonl");
    const live = this.store.live.get(productId);
    const fresh = live ? this.running.get(`${productId}/${live.version}`) : undefined;
    if (!existsSync(file) || !fresh || fresh.dataDir === oldDataDir) return 0;
    const open = new Map<string, string>();
    for (const line of readFileSync(file, "utf8").split("\n")) if (line.trim()) {
      const entry = JSON.parse(line) as { id: string; finished?: boolean };
      if (entry.finished) open.delete(entry.id);
      else open.set(entry.id, line);
    }
    if (open.size) appendFileSync(join(fresh.dataDir, "handover.jsonl"), [...open.values()].join("\n") + "\n");
    return open.size;
  }

  // Stops a version. The returned promise settles once the process has really exited (or after
  // 10 s): on Windows a running program keeps its folder locked, so a caller that deletes the
  // folder must wait for this (C13). Callers that do not delete anything need not wait.
  stop(productId: string, version: string): Promise<void> {
    const key = `${productId}/${version}`;
    const running = this.running.get(key);
    if (!running) return Promise.resolve();
    this.running.delete(key);
    const child = running.child;
    if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
    const exited = new Promise<void>((done) => {
      const timer = setTimeout(done, 10_000);
      child.once("exit", () => {
        clearTimeout(timer);
        done();
      });
    });
    child.kill();
    return exited;
  }

  stopAll(): void {
    for (const running of this.running.values()) running.child.kill();
    this.running.clear();
  }

  isRunning(productId: string, version: string): boolean {
    return this.running.has(`${productId}/${version}`);
  }

  private async waitHealthy(running: RunningVersion): Promise<boolean> {
    const deadline = Date.now() + this.options.healthTimeoutMs;
    while (Date.now() < deadline) {
      if (running.child.exitCode !== null) return false; // it crashed
      if (await this.isHealthy(running.url)) return true;
      await new Promise((r) => setTimeout(r, 200));
    }
    return false;
  }
}

// The file to start, from the app's package.json "main" (default server.js).
function readMain(dir: string): string {
  const pkgPath = join(dir, "package.json");
  if (!existsSync(pkgPath)) return "server.js";
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8")) as { main?: string };
  return pkg.main ?? "server.js";
}

// Asks the operating system for a free port by opening one and closing it again.
function freePort(): Promise<number> {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      const port = typeof address === "object" && address ? address.port : 0;
      server.close(() => resolvePort(port));
    });
  });
}
