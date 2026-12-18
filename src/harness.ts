// Puts the harness together: the front door, the pipeline behind it, the judge service, the
// deployer, the ledger and the GitHub bot. Both transports (relay.ts and server.ts) use this.
//
// Settings (in .env on the laptop, never committed):
//   GEMINI_API_KEY, NVIDIA_API_KEY   the free-tier model keys (D11; Groq dropped in D24)
//   GITHUB_BOT_TOKEN                                the bot's token (D18); without it, no product repository
//   DATA_DIR                                        runtime folder (default "runtime"; never committed)
//   BUDGET_USD                                      per-run budget for the kill switch (default 5)
//   MAX_BUILD_ATTEMPTS                              default 4
//   APPROVAL_WAIT_MINUTES                           how long to wait for Meaza's money-check approval (default 30)

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { createFrontDoor } from "./front-door.ts";
import { Store, type Order } from "./store.ts";
import { Traffic } from "./traffic.ts";
import { Deployer } from "./deploy.ts";
import { Ledger } from "./ledger.ts";
import { Guard } from "./guard.ts";
import { startJudge } from "./judge.ts";
import { chain, geminiNative, openAiCompatible, routingLog } from "./llm.ts";
import { ProductHome } from "./product-home.ts";
import { runOrder, type PipelineConfig } from "./pipeline.ts";

const NVIDIA = "https://integrate.api.nvidia.com/v1";

// Discovery and the mold writer: Qwen4 on NVIDIA, then the builders' Gemini chain, NVIDIA Lightning last (P35, P45).
const qwen = (maxTokens: number, timeoutMs: number) =>
  ({ name: "qwen4-35b", chat: openAiCompatible({ base_url: NVIDIA, api_key_env: "NVIDIA_API_KEY", model: "qwen/qwen4-35b-a3b", max_output_tokens: maxTokens, timeout_ms: timeoutMs }) });

function discoveryChain() {
  return chain([
    qwen(24_000, 240_000), // first since 15 Dec evening (D21, P45); 24,000 tokens: its thinking used 5,097 of 8,192 and cut the mold off (P46)
    { name: "gemini-3.5-flash-lite", chat: geminiNative("gemini-3.5-flash-lite", 8192, 60_000) },
    { name: "gemini-3.1-flash-lite", chat: geminiNative("gemini-3.1-flash-lite", 8192, 60_000) },
    { name: "gemini-3.5-flash", chat: geminiNative("gemini-3.5-flash", 8192, 120_000) },
    { name: "nemotron-3.5-lightning", chat: openAiCompatible({ base_url: NVIDIA, api_key_env: "NVIDIA_API_KEY", model: "nvidia/nemotron-3.5-lightning-30b-a3b", max_output_tokens: 8192, timeout_ms: 120_000 }) },
  ], "discovery");
}

// The examiner: writes the hidden checks and runs the agreement filter's predictions.
function examinerChain() {
  // D24 (Meaza, 15 Dec night): NVIDIA and Gemini only, no Groq. Order (P54): Gemini first, because it
  // answers in seconds and its free allowance is per day; NVIDIA's thinking models were cut off or
  // timed out at NVIDIA's 300-second limit on a full set of checks (C12). Nemotron 3 Ultra is last,
  // with a limit of 16,000 tokens and 280 s so it stops before NVIDIA's gateway does.
  return chain([
    { name: "gemini-3.5-flash-lite", chat: geminiNative("gemini-3.5-flash-lite", 16_000, 180_000) },
    { name: "gemini-3.1-flash-lite", chat: geminiNative("gemini-3.1-flash-lite", 16_000, 180_000) },
    { name: "gemini-3.5-flash", chat: geminiNative("gemini-3.5-flash", 16_000, 240_000) },
    { name: "gemma-4-31b", chat: geminiNative("gemma-4-31b-it", 16_000, 240_000) }, // 14,400 a day free (P54)
    { name: "nemotron-3-ultra", chat: openAiCompatible({ base_url: NVIDIA, api_key_env: "NVIDIA_API_KEY", model: "nvidia/nemotron-3-ultra-550b-a55b", max_output_tokens: 16_000, timeout_ms: 280_000 }) },
  ], "examiner");
}

// The judge service the apps ask when a decision needs reading (P26, P31): short timeouts, so
// one slow model cannot use up a delivery's deadline.
function judgeChain() {
  return chain([
    qwen(1024, 12_000), // first since 15 Dec evening (D21, P45)
    { name: "gemini-3.5-flash-lite", chat: geminiNative("gemini-3.5-flash-lite", 1024, 10_000) },
    { name: "gemini-3.1-flash-lite", chat: geminiNative("gemini-3.1-flash-lite", 1024, 10_000) },
    { name: "gemma-4-26b", chat: geminiNative("gemma-4-26b-a4b-it", 1024, 10_000) }, // 14,400 a day free (P54)
    { name: "nemotron-3.5-lightning", chat: openAiCompatible({ base_url: NVIDIA, api_key_env: "NVIDIA_API_KEY", model: "nvidia/nemotron-3.5-lightning-30b-a3b", max_output_tokens: 1024, timeout_ms: 12_000 }) },
  ], "judge");
}

export async function startHarness(input: { dataDir: string; log?: (m: string) => void }) {
  // A full path: Pi and the apps run from other folders, so a relative "runtime" would point
  // somewhere else for them (16 Dec practice: Pi could not find its model list, P58).
  const options = { ...input, dataDir: resolve(input.dataDir) };
  routingLog.file = join(options.dataDir, "routing.jsonl"); // every model-to-model move, for RESULTS.md
  const log = options.log ?? console.log;
  const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const store = new Store(options.dataDir);
  const traffic = new Traffic();
  const deployer = new Deployer(store, traffic, { logsDir: join(options.dataDir, "logs"), healthTimeoutMs: 20_000, drainTimeoutMs: 120_000 });
  const ledger = new Ledger(join(options.dataDir, "ledger"), {}); // free tier: no prices (D11)
  const guard = new Guard(Number(process.env.BUDGET_USD ?? 5), options.dataDir);
  // Every judgement is written down: question, answer, which model gave it (G45).
  mkdirSync(options.dataDir, { recursive: true });
  const judgementsFile = join(options.dataDir, "judgements.jsonl");
  const judge = await startJudge({
    chat: judgeChain(),
    onJudgement: (j) => appendFileSync(judgementsFile, JSON.stringify({ at: new Date().toISOString(), ...j }) + "\n"),
  });
  const token = process.env.GITHUB_BOT_TOKEN;

  const config: PipelineConfig = {
    dataDir: options.dataDir, store, deployer, ledger, guard,
    models: { questioner: discoveryChain(), moldWriter: discoveryChain(), examiner: examinerChain() },
    modelNames: { discovery: "qwen4 + gemini chain (P35, P45)", examiner: "gemini + nemotron chain (D24, P54)" },
    judgeUrl: judge.url,
    home: token ? new ProductHome({ token }) : null,
    // P114: 20 questions or 8 minutes, whichever comes first (graded Halden attempt 3 had to fit
    // before the 20:00 deadline; Qwen with thinking can take 15-40 s per question).
    maxQuestions: Number(process.env.MAX_QUESTIONS ?? 20),
    discoveryMinutes: Number(process.env.DISCOVERY_MINUTES ?? 8),
    maxAttempts: Number(process.env.MAX_BUILD_ATTEMPTS ?? 4),
    approvalWaitMs: Number(process.env.APPROVAL_WAIT_MINUTES ?? 30) * 60_000,
    log,
  };

  // A restart of the harness brings back the versions that were live (G10, G40): before, the apps
  // stopped with the harness, and after a restart every delivery was answered "rejected". The
  // released copy and its saved answers are on disk; the world's address and app token come from the
  // product's latest order. A world past its expiry is not reconnected.
  await restoreLive(store, deployer, options.dataDir, judge.url, log);

  // Orders for the same product run one after another (a change waits for the build before it).
  const queues = new Map<string, Promise<void>>();
  const onOrder = (order: Order) => {
    // During Check contract the world's address is synthetic: never start real work then.
    if (!String(order.world.mcp_url ?? "").startsWith("https://") && !process.env.ALLOW_LOCAL_WORLD) {
      log(`order ${order.order_id}: synthetic world, no work started`);
      return;
    }
    const before = queues.get(order.product_id) ?? Promise.resolve();
    queues.set(order.product_id, before.then(() => runOrder(order, config)));
  };

  // RETRY_ORDER=<order id>: start a failed order again, in the same Sim Hours run, if its world has
  // not expired (P105). For a run that is still open after the harness failed an order.
  const retryId = process.env.RETRY_ORDER;
  if (retryId) {
    const order = store.orders.get(retryId);
    const expires = Date.parse(String(order?.world?.expires_at ?? ""));
    if (!order) log(`retry: no order ${retryId} in the store`);
    // A failed order, or one cut off mid-way by a relay restart (it is not live and nothing runs it now).
    else if (order.state === "live") log(`retry: order ${retryId} is already live; nothing done`);
    else if (Number.isFinite(expires) && expires < Date.now()) log(`retry: order ${retryId}'s world expired at ${order.world.expires_at}; nothing done`);
    else {
      log(`retry: starting order ${retryId} again in run ${order.run_id} (it was ${order.state} at ${order.stage}: ${order.note})`);
      order.state = "queued"; order.stage = ""; order.note = "";
      store.saveOrder(order);
      onOrder(order);
    }
  }

  // G107 (Larkspur run 1): Sim Hours went down, the supervisor restarted the relay, and the change
  // order that was building was lost (only RETRY_ORDER's order was started again). So once the relay
  // is connected again, every order a restart cut off mid-way (not live, not failed, world not
  // expired) is started again by itself, one queue per product as usual.
  const IN_PROGRESS = new Set(["queued", "discovering", "building", "testing", "deploying"]);
  const resumeInterrupted = () => {
    for (const order of [...store.orders.values()].sort((a, b) => a.received_at.localeCompare(b.received_at))) {
      if (!IN_PROGRESS.has(order.state) || order.order_id === retryId) continue;
      const expires = Date.parse(String(order.world?.expires_at ?? ""));
      if (!Number.isFinite(expires) || expires < Date.now()) continue;
      log(`resume: starting order ${order.order_id} again in run ${order.run_id} (a restart cut it off while ${order.state} at ${order.stage})`);
      order.state = "queued"; order.stage = ""; order.note = "";
      store.saveOrder(order);
      onOrder(order);
    }
  };

  const { tools } = createFrontDoor(store, {
    name: pkg.name,
    version: pkg.version,
    repoUrl: process.env.HARNESS_REPO_URL ?? "https://github.com/MeazaTadele/Week-2_The-Verified-Delivery-Harness",
    harnesses: ["pi"],
    models: ["qwen4-35b", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite", "kimi-k3.1-pro", "gemini-3.5-flash", "nemotron-3.5-lightning"],
    deliverDeadlineSeconds: Number(process.env.DELIVER_DEADLINE_SECONDS ?? 60),
    traffic,
    onOrder,
    log,
  });

  // A webhook from the world (approval.decided, refund.settled) goes to the live version of the
  // product made in the same run. The app itself drops repeats by webhook id and event id.
  const onWebhook = async (id: string | undefined, body: Record<string, unknown>, runId: string | undefined) => {
    const order = [...store.orders.values()].find((o) => o.run_id === runId && o.kind === "new_product");
    const live = order ? store.live.get(order.product_id) : undefined;
    if (!live) return { received: false, reason: `no live product for run ${runId ?? "(none)"}` };
    const done = traffic.begin(order!.product_id, live.version);
    try {
      const response = await fetch(`${live.url}/webhook`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ webhook_id: id, ...body }),
        signal: AbortSignal.timeout(60_000),
      });
      const answer = await response.json().catch(() => ({}));
      return { received: response.ok, served_by_version: live.version, ...(typeof answer === "object" && answer ? answer : {}) };
    } finally {
      done();
    }
  };

  return { tools, store, deployer, onWebhook, resumeInterrupted, stop: () => { deployer.stopAll(); judge.server.close(); } };
}

export async function restoreLive(store: Store, deployer: Deployer, dataDir: string, judgeUrl: string, log: (m: string) => void): Promise<string[]> {
  const restored: string[] = [];
  for (const [pid, live] of [...store.live.entries()]) {
    if (deployer.isRunning(pid, live.version)) continue;
    const releaseDir = join(dataDir, "releases", pid, live.version);
    const order = [...store.orders.values()].filter((o) => o.product_id === pid).sort((a, b) => b.received_at.localeCompare(a.received_at))[0];
    const expires = Date.parse(String(order?.world?.expires_at ?? ""));
    if (!existsSync(releaseDir) || !order || (Number.isFinite(expires) && expires < Date.now())) continue;
    try {
      await deployer.release(pid, live.version, releaseDir, {
        WORLD_MCP_URL: String(order.world.mcp_url), APP_TOKEN: String(order.world.app_token), APP_VERSION: live.version, JUDGE_URL: judgeUrl,
      });
      restored.push(`${pid} ${live.version}`);
      log(`restart: ${pid} ${live.version} is live again`);
    } catch (error) {
      log(`restart: could not start ${pid} ${live.version}: ${(error as Error).message.slice(0, 200)}`);
    }
  }
  return restored;
}
