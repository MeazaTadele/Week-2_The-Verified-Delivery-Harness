// The pipeline: what the harness does with an order, from the order to the live app.
//
// New product (kind "new_product"):
//   1. discovery    ask the client's people, write the mold            (state "discovering")
//   2. home         make the product's repository and an issue           (GitHub bot, D18)
//   3. examiner     write the hidden checks from the mold                (state "testing")
//   4. approval     Meaza approves every money check (D13); the build runs meanwhile, the gate waits
//   5. build loop   Pi builds, practice run, gate; repeat until it passes (state "building")
//   6. commit       push the released code as the bot, naming issue and run
//   7. deploy       start the version against the live world, switch traffic to it (state "deploying")
//   8. release      mark_build_complete with version, repository and commit (state "live")
//
// Change order (kind "change"): the same steps, starting from the live product: the mold is
// updated from the change text, the checks are written again, the build starts from the live
// code, and the new version replaces the old one while it keeps serving (blue-green), then
// report_change_live.
//
// Every stage writes a ledger line. Where the checks live: <dataDir>/checks/<product>/, which the
// builder never sees (Pi's fence lets it read and write only the product folder).

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connectWorld, withNetworkRetry, type WorldClient } from "./world-client.ts";
import { discover } from "./discovery.ts";
import { readWorldSamples } from "./world-samples.ts";
import { actingChecks, askRelease, attemptOf, releaseDecision } from "./release-question.ts";
import { examine, markMoney, splitVisible, STAND_IN_FIXTURES } from "./examiner.ts";
import { activeCases, askStuck, moneyReviewSheet, pendingApprovals, setAsideIds, stuckDecision } from "./check-review.ts";
import { buildLoop, type GateOutcome, type RunningApp } from "./build-loop.ts";
import { prepareProductDir, toolsMarkdown, deliveriesMarkdown } from "./builder.ts";
import { runGate, type CaseResult } from "./gate.ts";
import { practiceFromSamples } from "./practice-run.ts";
import { practiceWorldAdapter } from "./checks/runner.ts";
import { isChangingTool, startStandInWorld, type PublishedTool } from "./stand-in-world.ts";
import { agreementFilter } from "./agreement.ts";
import { Mold, moldMarkdown, moldProblems, type QA, ensureContractKinds } from "./mold.ts";
import { addUsage, parseJsonReply, type ChatFn } from "./llm.ts";
import { NO_USAGE, type Ledger, type Usage } from "./ledger.ts";
import type { Guard } from "./guard.ts";
import type { Deployer } from "./deploy.ts";
import type { Store, Order, OrderState } from "./store.ts";
import type { ProductHome, Bot } from "./product-home.ts";
import { gitAsync } from "./product-home.ts";
import { loadCases, type CheckCase } from "./checks/case.ts";
import { contractChecks } from "./contract-checks.ts";

type Named = ChatFn & { lastModel?: () => string };

// Tools only the harness's factory token may call; the app's token cannot (factory contract v1).
export const FACTORY_ONLY_TOOLS = new Set(["view", "ask_person", "practice_reset", "mark_build_complete", "report_change_live"]);

export type PipelineConfig = {
  dataDir: string; // runtime folder: products, checks, releases, gate records
  store: Store;
  deployer: Deployer;
  ledger: Ledger;
  guard: Guard;
  models: { questioner: Named; moldWriter: Named; examiner: Named };
  modelNames: { discovery: string; examiner: string }; // for the ledger
  judgeUrl: string;
  home: ProductHome | null; // null: no GitHub token, so no repository (the release record says so)
  maxQuestions: number;
  discoveryMinutes?: number; // time cap on asking questions (P114)
  maxAttempts: number; // build attempts per order
  approvalWaitMs: number; // how long to wait for Meaza's approval of money checks
  log: (message: string) => void;
  // For tests: replace the world connection or the build loop.
  connect?: (url: string, token: string) => Promise<WorldClient>;
  buildLoop?: typeof buildLoop;
};

// What the harness keeps about a product between its order and its change orders.
type ProductState = {
  product_id: string;
  run_id: string;
  client_name: string;
  mold: Mold;
  conversation: QA[]; // discovery's questions and answers, which the mold's sources cite
  tools: PublishedTool[];
  repo: { full_name: string; html_url: string } | null;
  live_version: string;
  minor: number; // 0 for 1.0.0, 1 for 1.1.0, ...
};

const productFile = (config: PipelineConfig, productId: string) => join(config.dataDir, "products", productId, "state.json");
const productDir = (config: PipelineConfig, productId: string) => join(config.dataDir, "products", productId, "code");
const checksDir = (config: PipelineConfig, productId: string) => join(config.dataDir, "checks", productId);

// Moves an earlier run's code, checks and gate records of this product id to archive/<id>/<time>/,
// so a new order is built from nothing and judged only by its own checks (G75). Nothing is deleted.
export function archiveOldProduct(config: Pick<PipelineConfig, "dataDir" | "log">, productId: string, runId: string): string[] {
  const stamp = `${new Date().toISOString().replace(/[:.]/g, "-")}-before-${runId.replace(/[^A-Za-z0-9-]/g, "_")}`;
  const moved: string[] = [];
  for (const [name, from] of [
    ["code", join(config.dataDir, "products", productId, "code")],
    ["checks", join(config.dataDir, "checks", productId)],
    ["gate records", join(config.dataDir, "gate", productId)],
    ["releases", join(config.dataDir, "releases", productId)],
  ] as const) {
    if (!existsSync(from)) continue;
    const to = join(config.dataDir, "archive", productId, stamp, name.replace(" ", "-"));
    mkdirSync(join(to, ".."), { recursive: true });
    try {
      renameSync(from, to);
    } catch {
      // A folder still in use (Windows) is copied, then emptied as far as it can be.
      cpSync(from, to, { recursive: true });
      rmSync(from, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    }
    moved.push(name);
  }
  return moved;
}

function loadProduct(config: PipelineConfig, productId: string): ProductState | null {
  const file = productFile(config, productId);
  return existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as ProductState) : null;
}

function saveProduct(config: PipelineConfig, state: ProductState): void {
  mkdirSync(join(config.dataDir, "products", state.product_id), { recursive: true });
  writeFileSync(productFile(config, state.product_id), JSON.stringify(state, null, 2) + "\n");
}

function setState(config: PipelineConfig, order: Order, state: OrderState, stage: string, note: string): void {
  order.state = state;
  order.stage = stage;
  order.note = note.slice(0, 500);
  config.store.saveOrder(order);
  config.log(`order ${order.order_id}: ${state} / ${stage}: ${note}`);
}

// Runs an order to the end. Never throws: a failure becomes the order's "failed" state.
export async function runOrder(order: Order, config: PipelineConfig): Promise<void> {
  const connect = config.connect ?? connectWorld;
  let world: WorldClient | null = null;
  try {
    config.guard.mayContinue(order.run_id);
    world = await connect(String(order.world.mcp_url), String(order.world.factory_token));
    if (order.kind === "change") await changeProduct(order, world, config);
    else await newProduct(order, world, config);
  } catch (error) {
    setState(config, order, "failed", order.stage || "start", (error as Error).message);
  } finally {
    await world?.close().catch(() => {});
  }
}

async function newProduct(order: Order, world: WorldClient, config: PipelineConfig): Promise<void> {
  const pid = order.product_id;
  // A new order starts from nothing (G75): every practice run reuses the product id, and in run 5
  // Pi started from run 4's finished code and the approval script read run 4's checks.
  // An earlier run's version of this product may still be running (the relay restarts live
  // versions on start, P93). Its world is gone, and a new 1.0.0 is copied into the same release
  // folder, which Windows refuses while the old app runs from it (practice run 8: "EPERM …
  // releases\product-check-order-1\1.0.0"). So it is stopped first (P101, G86).
  // P137 (Larkspur run 4): 1.0.0 passed the gate and was started, then mark_build_complete got
  // Sim Hours' "internal: the call failed; try again" and the order failed. After a restart in the
  // same run, the release that passed is told to Sim Hours again; nothing is built again.
  const told = await tellAgain(order, world, config);
  if (told) return;
  const earlier = config.store.live.get(pid);
  if (earlier) {
    await config.deployer.stop(pid, earlier.version);
    config.store.clearLive(pid);
    config.log(`order ${order.order_id}: stopped ${pid} ${earlier.version} from an earlier run`);
  }
  // P127 (G112): a restart in the middle of an order (relay crash, Sim Hours outage) used to start it
  // over: discovery again, new checks, and Meaza's approvals moved to archive/. In Larkspur run 2 that
  // cost the whole build. If discovery already finished for this same run, its rules, checks and
  // approvals are kept, and only the build runs again. RETRY_FRESH=1 forces the old fresh start.
  const saved = loadProduct(config, pid);
  if (saved && saved.run_id === order.run_id && saved.mold && process.env.RETRY_FRESH !== "1") {
    config.log(`order ${order.order_id}: resume: discovery already finished in this run; keeping its ${saved.mold.rules.length} rules, the checks and the approvals (P127)`);
    await buildAndRelease(order, world, config, saved, { version: "1.0.0", issue: null, bot: null, fresh: true, resume: true });
    return;
  }
  const moved = archiveOldProduct(config, pid, order.run_id);
  if (moved.length) config.log(`order ${order.order_id}: moved the earlier ${moved.join(", ")} of ${pid} aside (archive/${pid}/)`);
  // The factory token also lists the harness's own tools (view, ask_person, ...). The app never has
  // them in the shift, so neither the builder nor the stand-in world sees them (C11, cause E: the
  // built app called ask_person to hand a ticket over).
  const tools = ((await world.tools()) as PublishedTool[]).filter((t) => !FACTORY_ONLY_TOOLS.has(t.name));
  mkdirSync(join(config.dataDir, "products", pid), { recursive: true });
  writeFileSync(join(config.dataDir, "products", pid, "world-tools.json"), JSON.stringify(tools, null, 2) + "\n");
  const info = (stage: string, harness: string, model: string) => ({ product_id: pid, order_id: order.order_id, run_id: order.run_id, stage, harness, model });

  // 1. Discovery.
  setState(config, order, "discovering", "discovery", "asking the client's people");
  const found = await config.ledger.stage(info("discovery", "none", config.modelNames.discovery), async () => {
    const r = await discover({
      order: { order_id: order.order_id, run_id: order.run_id, product_id: pid, client_name: order.client_name, request_text: order.request_text },
      world, questioner: config.models.questioner, moldWriter: config.models.moldWriter, guard: config.guard,
      conversationsDir: join(config.dataDir, "conversations"), maxQuestions: config.maxQuestions, log: config.log, maxMinutes: config.discoveryMinutes,
    });
    config.log(`order ${order.order_id}: discovery asked ${r.conversation.length} questions; mold has ${r.mold.rules.length} rules`);
    return { value: r, usage: r.usage, outcome: "passed" as const, note: `${r.conversation.length} questions, ${r.mold.rules.length} rules` };
  });
  const mold = found.mold;
  // P131: saved before anything else can fail, so a restart keeps discovery's work (P127).
  saveProduct(config, { product_id: pid, run_id: order.run_id, client_name: order.client_name, mold, conversation: found.conversation, tools, repo: null, live_version: "", minor: 0 });

  // 2. The product's home on GitHub.
  const repo = await openHome(config, order, `Build ${order.client_name} app 1.0.0`, `Order ${order.order_id}, run ${order.run_id}.\n\n${order.request_text}`);

  const state: ProductState = { product_id: pid, run_id: order.run_id, client_name: order.client_name, mold, conversation: found.conversation, tools, repo: repo?.repo ?? null, live_version: "", minor: 0 };
  saveProduct(config, state);
  await buildAndRelease(order, world, config, state, { version: "1.0.0", issue: repo?.issue ?? null, bot: repo?.bot ?? null, fresh: true });
}

async function changeProduct(order: Order, world: WorldClient, config: PipelineConfig): Promise<void> {
  const state = loadProduct(config, order.product_id);
  if (!state || !state.live_version) throw new Error(`no live product ${order.product_id} to change`);
  const info = { product_id: state.product_id, order_id: order.order_id, run_id: order.run_id, stage: "change-mold", harness: "none", model: config.modelNames.discovery };

  // 1. The mold, updated from the change order's text.
  setState(config, order, "discovering", "change-mold", "updating the mold from the change order");
  const mold = await config.ledger.stage(info, async () => {
    const r = await updateMold(state.mold, state.conversation, order, config.models.moldWriter);
    return { value: r.mold, usage: r.usage, outcome: "passed" as const, note: `mold version ${r.mold.version}` };
  });
  const previous = state.mold; // the checks of its unchanged rules are reused (G49, P66)
  state.mold = mold;
  state.minor += 1;
  const version = `1.${state.minor}.0`;
  const repo = state.repo ? await openHome(config, order, `Change ${state.client_name} app to ${version}`, `Change order ${order.order_id}, run ${order.run_id}.\n\n${order.request_text}`) : null;
  saveProduct(config, state);
  await buildAndRelease(order, world, config, state, { version, issue: repo?.issue ?? null, bot: repo?.bot ?? null, fresh: false, previous });
}

// Steps 3 to 8, shared by a new product and a change.
async function buildAndRelease(
  order: Order, world: WorldClient, config: PipelineConfig, state: ProductState,
  options: { version: string; issue: number | null; bot: Bot | null; fresh: boolean; previous?: Mold; resume?: boolean },
): Promise<void> {
  const pid = state.product_id;
  const { mold, tools } = state;
  const info = (stage: string, harness: string, model: string) => ({ product_id: pid, order_id: order.order_id, run_id: order.run_id, stage, harness, model });
  const checks = join(checksDir(config, pid), `mold-v${mold.version}`);
  const approvalsFile = join(checksDir(config, pid), "approvals.json");

  // Real answers of the world's list tools and the pages they name (P108, P110): for the examiner, and
  // for the builder in WORLD_TOOLS.md (P111: in graded attempt 2 the app looked for "page_id", never
  // read the policy, and escalated every ticket; the real list names pages with "id").
  const worldSamples = await readWorldSamples(world, tools, config.log);
  // P127: after a restart in the same run, the checks already written (and approved) are used again.
  const resumed = options.resume ? resumedChecks(checks, mold) : null;
  let hidden: CheckCase[];
  let visible: CheckCase[];
  let warnings: Record<string, string[]>;
  if (resumed) {
    config.log(`order ${order.order_id}: resume: reusing ${resumed.hidden.length} checks written before the restart; approvals already given still hold`);
    ({ hidden, visible, warnings } = resumed);
  } else {
  // 3a. A change order (G49, P66): the checks of rules whose text did not change are reused as they
  //     are, so their approvals still hold, and the examiner writes checks only for the rest.
  const reused = options.previous ? reusableChecks(config, pid, options.previous, mold) : null;
  if (reused) {
    config.log(`order ${order.order_id}: reusing ${reused.hidden.length + reused.visible.length} checks of unchanged rules; new checks only for ${reused.focus.join(", ") || "nothing"}`);
  }

  // 3. The examiner writes the checks. They stay in the checks store, outside the product folder.
  setState(config, order, "testing", "examiner", reused ? `writing checks for the changed rules: ${reused.focus.join(", ")}` : "writing the hidden checks");
  const exam = reused && !reused.focus.length
    ? { cases: [] as CheckCase[], samples: [] as CheckCase[], rejected: [], adjusted: [], warnings: {} as Record<string, string[]>, usage: NO_USAGE }
    : await config.ledger.stage(info("examiner", "none", config.modelNames.examiner), async () => {
      const r = await examine({
        mold, tools, fixturesFormat: STAND_IN_FIXTURES, examiner: config.models.examiner, storeDir: checks,
        worldSamples,
        ...(reused ? { focusRules: reused.focus, takenIds: [...reused.hidden, ...reused.visible].map((c) => c.id) } : {}),
      });
      return { value: r, usage: r.usage, outcome: (r.cases.length ? "passed" : "failed") as "passed" | "failed", note: `${r.cases.length} checks kept, ${r.rejected.length} rejected${reused ? `; ${reused.hidden.length + reused.visible.length} reused` : ""}` };
    });
  if (!exam.cases.length && !(reused && reused.hidden.length)) throw new Error("the examiner wrote no usable checks");
  // Written after the examiner, which starts its store afresh.
  if (reused) {
    mkdirSync(join(checks, "cases"), { recursive: true });
    for (const c of [...reused.hidden, ...reused.visible]) writeFileSync(join(checks, "cases", `${c.id}.json`), JSON.stringify(c, null, 2) + "\n");
  }
  // Money is also decided in code (P37); the checks store is rewritten so the approval script and
  // the gate read the same checks.
  const allMarked = markMoney(exam.cases);

  // 3b. The agreement filter (D14, P19): the examiner predicts each check's outcome twice more
  // without seeing the check's answer; a check is kept only if a prediction agrees with it. Dropped
  // checks move to dropped/ with the reason, so the approval script and the gate never see them.
  setState(config, order, "testing", "examiner", "checking the checks (agreement)");
  const agreement = !allMarked.length
    ? { kept: [] as CheckCase[], records: [] as { id: string; kept: boolean }[], rounds_run: 0, errors: [] as string[], usage: NO_USAGE }
    : await config.ledger.stage(info("agreement", "none", config.modelNames.examiner), async () => {
    const r = await agreementFilter({ cases: allMarked, moldText: moldMarkdown(mold), model: config.models.examiner });
    const dropped = r.records.filter((x) => !x.kept).length;
    return { value: r, usage: r.usage, outcome: (r.rounds_run ? "passed" : "error") as "passed" | "error", note: `${r.rounds_run} prediction rounds; ${dropped} of ${allMarked.length} checks dropped${r.errors.length ? `; ${r.errors.join(" | ")}` : ""}` };
  });
  writeFileSync(join(checks, "agreement.json"), JSON.stringify({ rounds_run: agreement.rounds_run, errors: agreement.errors, records: agreement.records }, null, 2) + "\n");
  // If the filter drops EVERY check, the filter itself is more likely wrong than every check (graded
  // Halden attempt 1, 16 Dec: the order failed here). The checks are then all kept; the money checks
  // still go to Meaza one by one, and she sets aside the bad ones (P104, G90).
  if (allMarked.length && !agreement.kept.length && !(reused && reused.hidden.length)) {
    config.log(`order ${order.order_id}: the agreement filter dropped all ${allMarked.length} checks; keeping them all for Meaza's review (P104; reasons in agreement.json)`);
    agreement.kept = allMarked;
    agreement.records = agreement.records.map((r) => ({ ...r, kept: true }));
  }
  mkdirSync(join(checks, "dropped"), { recursive: true });
  for (const r of agreement.records.filter((x) => !x.kept)) {
    const from = join(checks, "cases", `${r.id}.json`);
    if (existsSync(from)) renameSync(from, join(checks, "dropped", `${r.id}.json`));
  }
  const marked = agreement.kept;
  if (!marked.length && !(reused && reused.hidden.length)) throw new Error("the agreement filter dropped every check");
  for (const c of marked) writeFileSync(join(checks, "cases", `${c.id}.json`), JSON.stringify(c, null, 2) + "\n");
  const split = splitVisible(marked);
  // Reused checks keep the side they were on: a hidden check never becomes visible to the builder.
  hidden = [...(reused?.hidden ?? []), ...split.hidden];
  // The harness's own contract checks (P97): every scheduled kind must be answered "handled".
  for (const c of contractChecks(mold)) if (!hidden.some((h) => h.id === c.id)) hidden.push(c);
  // What the builder may see: the examiner's practice samples (never used by the gate, P40) and
  // the few non-money checks split off as samples (P34).
  visible = [...exam.samples, ...(reused?.visible ?? []), ...split.visible];
  // The builder may see the contract checks too: they come from the public contract, not the mold.
  for (const c of contractChecks(mold)) if (!visible.some((v) => v.id === `sample-${c.id}`)) visible.push({ ...c, id: `sample-${c.id}` });
  writeFileSync(join(checks, "split.json"), JSON.stringify({ visible: visible.map((c) => c.id), hidden: hidden.map((c) => c.id) }, null, 2) + "\n");
  warnings = exam.warnings ?? {};
  }

  // 4. Meaza approves the money checks (D13). An approval holds for a check as long as its text
  //    is unchanged, so after a change order only new or changed money checks wait.
  // The mold is copied next to the sheet, so the rules can be read while approving.
  writeFileSync(join(checks, "MOLD.md"), moldMarkdown(mold));
  // The build starts at once; only the gate waits for Meaza's answers (practice run 4: the change
  // was built and passed, but the run ended while it was being started, after a wait for approval
  // then two builds). The builder never sees the hidden checks, so her answers do not change what it
  // builds; they decide which checks gate the release. A refusal to wait (timeout) is kept for the
  // gate, which then fails the order as before.
  const approved = waitForApprovals(order, config, hidden, approvalsFile, checks, warnings);
  approved.catch(() => {}); // seen by the gate's await; not an unhandled rejection meanwhile

  // 5. Two stand-in worlds made from the world's own tool list (D20):
  //    - one the builder may read (world_read), seeded only with the visible samples;
  //    - one the app is tested against (practice run and gate). The builder never reaches it.
  const readWorld = await startStandInWorld({ tools });
  const testWorld = await startStandInWorld({ tools });
  try {
    const readAdmin = practiceWorldAdapter(readWorld.url);
    await readAdmin.reset();
    for (const sample of visible) await readAdmin.seed(sample.fixtures);

    const dir = productDir(config, pid);
    const sampleNote = visible.length
      ? `\nPractice samples (what the practice run sends; world_read shows their data): ${visible.map((c) => `\`${c.id}\` ${c.title}`).join("; ")}.\n`
      : "";
    prepareProductDir(dir, { mold: moldMarkdown(mold), worldTools: toolsMarkdown(tools, worldSamples), deliveries: deliveriesMarkdown(mold.delivery_kinds, tools.map((t) => t.name)) + sampleNote });

    setState(config, order, "building", "build", `building ${options.version}`);
    const loop = config.buildLoop ?? buildLoop;
    const attemptPrefix = `${options.version}-try`;
    const running: RunningApp[] = [];
    const result = await loop({
      dir, agentDir: join(config.dataDir, "pi-agent"), maxAttempts: config.maxAttempts, versionPrefix: attemptPrefix,
      worldRead: { url: `${readWorld.url}/mcp`, token: "stand-in" },
      practice: (app, tag) => practiceFromSamples({ appUrl: app.url, dataDir: app.dataDir, tag, samples: visible, world: practiceWorldAdapter(testWorld.url) }),
      deploy: async (version) => {
        const v = await config.deployer.start(`${pid}-test`, version, dir, { WORLD_MCP_URL: `${testWorld.url}/mcp`, APP_TOKEN: "stand-in", APP_VERSION: version, JUDGE_URL: config.judgeUrl }, { freshData: true });
        const app = { url: v.url, dataDir: v.dataDir, stop: () => config.deployer.stop(`${pid}-test`, version) };
        running.push(app);
        return app;
      },
      gate: async (app, version): Promise<GateOutcome> => {
        await approved;
        setState(config, order, "testing", "gate", `checking ${version}`);
        const record = await runGate({
          // Checks a person set aside (P59, P60) no longer gate; the gate record lists them.
          product_id: pid, version, cases: activeCases(hidden, approvalsFile), ruleIds: mold.rules.map((r) => r.id), appUrl: app.url, worldUrl: testWorld.url,
          generatedDir: join(checks, "generated", version), recordsDir: join(config.dataDir, "gate", pid), moneyRepeats: 2, approvalsFile,
          webhookKinds: mold.delivery_kinds.filter((d) => /^\s*webhook/i.test(d.meaning)).map((d) => d.kind),
        });
        setState(config, order, "building", "build", `${version}: ${record.verdict} (${record.reason})`);
        const failed = record.cases.filter((c) => !c.passed);
        // P124 (G108, Meaza's option b): a release that no passing check shows doing real work waits
        // for a person (release.json, answered with npm run approve).
        if (record.verdict === "release") {
          const passedCases = hidden.filter((c) => record.cases.some((r) => r.id === c.id && r.passed));
          const changing = new Set(tools.filter((t) => isChangingTool(t as PublishedTool)).map((t) => t.name));
          if (!actingChecks(passedCases, changing).length) {
            const rebuild = await askAboutRelease(order, config, version, passedCases, record.cases.map((c) => c.id), record.rules_without_check, checksDir(config, pid));
            if (rebuild) {
              const asked: CaseResult = { id: "person-asked-for-rebuild", rules: [], money: false, attempts: [false], passed: false, errors: [rebuild] };
              return { verdict: "block", passed: record.cases.length - failed.length, total: record.cases.length + 1, failed: [...failed, asked], cases: [...record.cases, asked] };
            }
          }
        }
        return { verdict: record.verdict, passed: record.cases.length - failed.length, total: record.cases.length, failed, cases: record.cases };
      },
      onStuck: (failed) => askAboutStuckCheck(order, config, hidden.find((c) => c.id === failed.id), failed.errors, warnings[failed.id] ?? [], checksDir(config, pid), approvalsFile),
      log: config.log,
    });
    await Promise.all(running.map((app) => app.stop()));

    // One ledger line per build attempt (Pi's tokens) and per gate run.
    for (const a of result.attempts) {
      const usage = a.build.reduce<Usage>((sum, r) => addUsage(sum, r.usage), NO_USAGE);
      const seconds = a.build_seconds;
      const now = new Date();
      config.ledger.write({
        ...info("implement", "pi", a.model), usage, cost_usd: 0, cost_note: a.model.startsWith("openrouter/") ? "paid through OpenRouter (P125); the price is not worked out here: see the key's usage on OpenRouter" : "free tier (D11); provider list price not charged",
        started_at: new Date(now.getTime() - seconds * 1000).toISOString(), ended_at: now.toISOString(), seconds,
        outcome: a.gate?.verdict === "release" ? "passed" : "failed", commit: null,
        note: `attempt ${a.attempt} (${a.version}): ${a.gate ? `gate ${a.gate.passed}/${a.gate.total} ${a.gate.verdict}` : `no gate: ${a.problems[0] ?? "crashed in practice"}`}`,
      });
    }
    if (!result.released) {
      const best = result.best?.gate;
      throw new Error(`no build passed the gate in ${result.attempts.length} attempts${best ? ` (best ${best.passed}/${best.total})` : ""}`);
    }
  } finally {
    readWorld.server.close();
    testWorld.server.close();
  }

  // 6. Commit the released code: as the bot, pushed, naming the issue and the run. Without the
  //    bot's token the commit stays local, because the contract needs a commit id either way
  //    (report_change_live refuses a call without commit_sha: found by test/pipeline.test.ts).
  const dir = productDir(config, pid);
  setState(config, order, "deploying", "commit", `committing ${options.version}`);
  const summary = `Release ${options.version} for order ${order.order_id}`;
  const home = config.home;
  const pushed = home && state.repo && options.bot && options.issue;
  // The push to GitHub runs after the switch (G69): it is awaited at the end of this function.
  let pushing: Promise<string | null> = Promise.resolve(null);
  const commit = await config.ledger.stage(info("commit", "none", "none"), async () => {
    const sha = pushed
      ? await home!.commitAndPush({ dir, fullName: state.repo!.full_name, bot: options.bot!, issue: options.issue!, runId: order.run_id, summary, pushLater: (p) => { pushing = p; p.catch(() => {}); } })
      : await localCommit(dir, `${summary}\n\nRun: ${order.run_id}\nMade by the delivery harness (no bot token: not pushed).`);
    return { value: sha, outcome: "passed" as const, commit: sha, note: pushed ? `committed; pushed to ${state.repo!.full_name} after the switch` : "local commit only (no GITHUB_BOT_TOKEN)" };
  });

  // 7. Deploy against the live world. A copy of the released code is started, so later builds in
  //    the product folder never touch the running version. Traffic switches once it is healthy.
  setState(config, order, "deploying", "deploy", `starting ${options.version}`);
  const releaseDir = join(config.dataDir, "releases", pid, options.version);
  // A version of the same number still running from this folder is stopped before it is replaced
  // (P101): on Windows a running app locks its folder.
  if (config.deployer.isRunning(pid, options.version)) await config.deployer.stop(pid, options.version);
  rmSync(releaseDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  cpSync(dir, releaseDir, { recursive: true, filter: (src) => !/[\\/](data|\.git|node_modules)$/.test(src) && !src.endsWith("FEEDBACK.md") });
  await config.ledger.stage(info("deploy", "none", "none"), async () => {
    await config.deployer.release(pid, options.version, releaseDir, {
      WORLD_MCP_URL: String(order.world.mcp_url), APP_TOKEN: String(order.world.app_token), APP_VERSION: options.version, JUDGE_URL: config.judgeUrl,
    });
    return { value: null, outcome: "passed" as const, commit, note: `${options.version} is live` };
  });

  // 8. Tell Sim Hours. Over the relay there is no webhook_url or endpoints (the contract page).
  const releaseRecord: Record<string, unknown> = {
    product_id: pid, version: options.version,
    notes: `Built by the delivery harness from mold v${mold.version}; ${hiddenNote(checks)}`,
  };
  if (state.repo) releaseRecord.repo_url = state.repo.html_url;
  releaseRecord.commit_sha = commit;
  writePending(config, { run_id: order.run_id, order_id: order.order_id, product_id: pid, version: options.version, fresh: options.fresh, commit, release: releaseRecord });
  await tellSimHours(world, config, order, options.fresh, options.version, commit, releaseRecord);
  await finishRelease(order, config, state, options.version, commit, options.issue, pushing);
}

// The last steps of a release, after Sim Hours knows of it (shared with tellAgain, P137).
async function finishRelease(order: Order, config: PipelineConfig, state: ProductState, version: string, commit: string | null, issue: number | null, pushing: Promise<string | null>): Promise<void> {
  const pid = state.product_id;
  const options = { version, issue };

  // How long the order took, from its arrival to live (G69: a change must go live before the shift ends).
  const arrived = Date.parse(order.received_at ?? "");
  if (Number.isFinite(arrived)) config.log(`order ${order.order_id}: ${options.version} live ${Math.round((Date.now() - arrived) / 1000)} s after the order arrived`);
  const pushedTo = await pushing.catch((e) => { config.log(`pushing ${options.version} to GitHub failed: ${(e as Error).message.slice(0, 300)}`); return null; });
  if (pushedTo) config.log(`pushed ${options.version} to ${state.repo!.full_name}, branch ${pushedTo}${pushedTo === "main" ? "" : " (main holds an earlier run's code: P99)"}`);

  if (config.home && state.repo && options.issue) {
    await config.home.closeIssue(state.repo.full_name, options.issue, `Released ${options.version}${commit ? ` at ${commit}` : ""} in run ${order.run_id}.`).catch((e) => config.log(`closing the issue failed: ${(e as Error).message}`));
  }
  state.live_version = options.version;
  saveProduct(config, state);
  mkdirSync(join(config.dataDir, "records"), { recursive: true });
  writeFileSync(join(config.dataDir, "records", `release-${pid}-${options.version}.json`), JSON.stringify({
    product_id: pid, version: options.version, commit, repo_url: state.repo?.html_url ?? null, order_id: order.order_id, run_id: order.run_id, at: new Date().toISOString(),
  }, null, 2) + "\n");
  order.release = { version: options.version };
  rmSync(pendingFile(config, pid), { force: true });
  setState(config, order, "live", "live", `${options.version} is live${commit ? ` (${commit.slice(0, 7)})` : ""}`);
}

// P137: Sim Hours answered mark_build_complete with "internal … the call failed; try again" (an
// answer, not a dropped connection, so withNetworkRetry did not repeat it). The harness's own calls
// are idempotent per run, so they are sent again on such answers: after 5, 10, 20, 30, 30, 60, 60
// and 60 s, about 4.5 min in all.
export const TELL_PAUSES = [5_000, 10_000, 20_000, 30_000, 30_000, 60_000, 60_000, 60_000];
const SAY_AGAIN = /internal|try again|retry|busy|unavailable|timed out/i;
export async function tellSimHours(
  world: WorldClient, config: PipelineConfig, order: Order, fresh: boolean, version: string, commit: string | null,
  release: Record<string, unknown>, pauses = TELL_PAUSES,
): Promise<void> {
  const tool = fresh ? "mark_build_complete" : "report_change_live";
  const args = fresh ? { order_id: order.order_id, release } : { order_id: order.order_id, version, commit_sha: commit };
  for (let i = 0; ; i++) {
    try {
      await world.call(tool, args);
      if (i) config.log(`order ${order.order_id}: ${tool} went through on try ${i + 1}`);
      return;
    } catch (error) {
      const message = (error as Error).message ?? "";
      if (i >= pauses.length || !SAY_AGAIN.test(message)) throw error;
      config.log(`order ${order.order_id}: ${tool} failed (${message.slice(0, 160)}); sending it again in ${Math.round(pauses[i] / 1000)} s`);
      await new Promise((r) => setTimeout(r, pauses[i]));
    }
  }
}

type Pending = { run_id: string; order_id: string; product_id: string; version: string; fresh: boolean; commit: string | null; release: Record<string, unknown> };
function pendingFile(config: PipelineConfig, pid: string): string {
  return join(config.dataDir, "records", `pending-release-${pid}.json`);
}
function writePending(config: PipelineConfig, p: Pending): void {
  mkdirSync(join(config.dataDir, "records"), { recursive: true });
  writeFileSync(pendingFile(config, p.product_id), JSON.stringify(p, null, 2) + "\n");
}

// P137: a release that failed before the pending record existed (Larkspur run 4, 19 Dec): the
// version is live in the store, its release folder exists, and a gate record written after the order
// arrived says "release". The commit is the product folder's last commit.
async function pendingFromDisk(order: Order, config: PipelineConfig, state: ProductState | null): Promise<Pending | null> {
  const pid = order.product_id;
  const live = config.store.live.get(pid);
  if (!state || state.run_id !== order.run_id || !live || order.kind !== "new_product") return null;
  const gates = join(config.dataDir, "gate", pid);
  const arrived = Date.parse(order.received_at ?? "");
  if (!existsSync(gates) || !Number.isFinite(arrived)) return null;
  const passed = readdirSync(gates).filter((f) => f.endsWith(".json")).some((f) => {
    const at = statSync(join(gates, f)).mtimeMs;
    try { return at >= arrived && (JSON.parse(readFileSync(join(gates, f), "utf8")) as { verdict?: string }).verdict === "release"; } catch { return false; }
  });
  if (!passed) return null;
  const commit = await gitAsync(productDir(config, pid), ["rev-parse", "HEAD"]).catch(() => null);
  const release: Record<string, unknown> = {
    product_id: pid, version: live.version,
    notes: `Built by the delivery harness from mold v${state.mold.version}; ${hiddenNote(join(checksDir(config, pid), `mold-v${state.mold.version}`))}`,
  };
  if (state.repo) release.repo_url = state.repo.html_url;
  release.commit_sha = commit;
  return { run_id: order.run_id, order_id: order.order_id, product_id: pid, version: live.version, fresh: true, commit, release };
}

// P137: on a restart (RETRY_ORDER) of an order whose release passed the gate and was started in this
// same run, but Sim Hours never took the news, only the news is sent again. The app is started
// again from its release folder if the restart has not done so already.
export async function tellAgain(order: Order, world: WorldClient, config: PipelineConfig): Promise<boolean> {
  const pid = order.product_id;
  const file = pendingFile(config, pid);
  const state = loadProduct(config, pid);
  const p = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) as Pending : await pendingFromDisk(order, config, state);
  if (!p) return false;
  const releaseDir = join(config.dataDir, "releases", pid, p.version);
  if (p.run_id !== order.run_id || p.order_id !== order.order_id || !state || !existsSync(releaseDir)) return false;
  config.log(`order ${order.order_id}: resume: ${p.version} already passed the gate in this run; telling Sim Hours again, with no new build (P137)`);
  if (!config.deployer.isRunning(pid, p.version)) {
    setState(config, order, "deploying", "deploy", `starting ${p.version} again`);
    await config.deployer.release(pid, p.version, releaseDir, {
      WORLD_MCP_URL: String(order.world.mcp_url), APP_TOKEN: String(order.world.app_token), APP_VERSION: p.version, JUDGE_URL: config.judgeUrl,
    });
  }
  await tellSimHours(world, config, order, p.fresh, p.version, p.commit, p.release);
  await finishRelease(order, config, state, p.version, p.commit, null, Promise.resolve(null));
  return true;
}

// G49, P66: the checks of the previous mold that test only rules (and decisions) whose text is
// unchanged, kept on the side (hidden or visible) they were on. "focus" lists the new or changed
// rule ids, the only ones the examiner writes checks for. Returns null if the previous checks
// cannot be read, so the examiner writes all checks again, as before.
export function reusableChecks(config: Pick<PipelineConfig, "dataDir">, pid: string, previous: Mold, mold: Mold): { hidden: CheckCase[]; visible: CheckCase[]; focus: string[] } | null {
  const dir = join(checksDir(config as PipelineConfig, pid), `mold-v${previous.version}`);
  if (!existsSync(join(dir, "split.json")) || !existsSync(join(dir, "cases"))) return null;
  const text = (m: Mold) => new Map([...m.rules, ...m.decisions].map((r) => [r.id, r.text]));
  const before = text(previous);
  const now = text(mold);
  const same = new Set([...now].filter(([id, t]) => before.get(id) === t).map(([id]) => id));
  const split = JSON.parse(readFileSync(join(dir, "split.json"), "utf8")) as { visible: string[]; hidden: string[] };
  const old = loadCases(join(dir, "cases")).filter((c) => c.rules.length && c.rules.every((r) => same.has(r)));
  const focus = mold.rules.map((r) => r.id).filter((id) => !same.has(id));
  return {
    hidden: old.filter((c) => split.hidden.includes(c.id)),
    visible: old.filter((c) => split.visible.includes(c.id)),
    focus,
  };
}

// P127: the checks of an order cut off by a restart in the same run, as the examiner and the agreement
// filter left them (split.json says which side each is on). Null if they were not all written yet,
// so the examiner writes them again.
export function resumedChecks(checks: string, mold: Mold): { hidden: CheckCase[]; visible: CheckCase[]; warnings: Record<string, string[]> } | null {
  if (!existsSync(join(checks, "split.json")) || !existsSync(join(checks, "cases"))) return null;
  const split = JSON.parse(readFileSync(join(checks, "split.json"), "utf8")) as { visible: string[]; hidden: string[] };
  const all = new Map<string, CheckCase>();
  for (const c of loadCases(join(checks, "cases"))) all.set(c.id, c);
  if (existsSync(join(checks, "samples"))) for (const c of loadCases(join(checks, "samples"))) all.set(c.id, c);
  for (const c of contractChecks(mold)) {
    if (!all.has(c.id)) all.set(c.id, c);
    if (!all.has(`sample-${c.id}`)) all.set(`sample-${c.id}`, { ...c, id: `sample-${c.id}` });
  }
  const pick = (ids: string[]) => ids.map((id) => all.get(id)).filter((c): c is CheckCase => !!c);
  const hidden = pick(split.hidden);
  if (!hidden.length || hidden.length < split.hidden.length) return null;
  const file = join(checks, "field-warnings.json");
  return { hidden, visible: pick(split.visible), warnings: existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Record<string, string[]>) : {} };
}

function hiddenNote(checks: string): string {
  try {
    const split = JSON.parse(readFileSync(join(checks, "split.json"), "utf8")) as { visible: string[]; hidden: string[] };
    return `gate passed ${split.hidden.length} hidden checks (money checks run twice)`;
  } catch {
    return "gate passed";
  }
}

async function openHome(config: PipelineConfig, order: Order, title: string, body: string) {
  if (!config.home) {
    config.log("no GITHUB_BOT_TOKEN: the product gets no repository (the release record will say so)");
    return null;
  }
  const home = config.home;
  // P131: GitHub is tried again on a dropped connection, and if it still fails the order goes on
  // without a repository (the release record says so). In the 19 Dec rehearsal one "fetch failed"
  // here failed the whole order right after discovery.
  try {
    return await withNetworkRetry(async () => {
      const { repoName } = await import("./product-home.ts");
      const bot = await home.bot();
      const repo = await home.ensureRepo(repoName(order.client_name), `${order.client_name}: built by the delivery harness`);
      const issue = await home.openIssue(repo.full_name, title, body);
      return { bot, repo: { full_name: repo.full_name, html_url: repo.html_url }, issue: issue.number };
    }, [2_000, 5_000]);
  } catch (error) {
    config.log(`order ${order.order_id}: GitHub did not answer (${(error as Error).message.slice(0, 120)}); going on without the product's repository this time (P131)`);
    return null;
  }
}

async function waitForApprovals(order: Order, config: PipelineConfig, cases: CheckCase[], file: string, checks: string, warnings: Record<string, string[]>): Promise<void> {
  const sheet = join(checks, "MONEY_CHECKS.md");
  writeFileSync(sheet, moneyReviewSheet(cases, warnings));
  const deadline = Date.now() + config.approvalWaitMs;
  let waiting = pendingApprovals(cases, file);
  if (!waiting.length) return;
  process.stdout.write("\u0007"); // the terminal bell: a change waits on her (G69)
  setState(config, order, "testing", "approval", `waiting for Meaza to approve ${waiting.length} money checks: read ${sheet} (rules: ${join(checks, "MOLD.md")}), then run: npm run approve -- ${order.product_id}`);
  while (waiting.length) {
    if (Date.now() > deadline) throw new Error(`money checks not approved in time: ${waiting.join(", ")}`);
    config.guard.mayContinue(order.run_id);
    await new Promise((r) => setTimeout(r, 2000));
    waiting = pendingApprovals(cases, file);
  }
  config.log(`order ${order.order_id}: money checks approved`);
}

// G55, P60: the same single check failed two builds in a row. Ask Meaza: keep it, or set it aside.
// Nothing is set aside without a person: if no answer comes in time, the check is kept.
// P124: asks a person whether a build that no check shows doing real work may go live. Answers the
// feedback for the coding agent when the person asks for a rebuild, or null to release.
async function askAboutRelease(order: Order, config: PipelineConfig, version: string, passed: CheckCase[], gatedIds: string[], rulesWithoutCheck: string[], root: string): Promise<string | null> {
  const file = join(root, "release.json");
  const approvalsFile = join(root, "approvals.json");
  const approvals = existsSync(approvalsFile) ? (JSON.parse(readFileSync(approvalsFile, "utf8")) as Record<string, { decision?: string }>) : {};
  askRelease(file, {
    version, attempt: attemptOf(version), max_attempts: config.maxAttempts,
    passed: passed.map((c) => ({ id: c.id, title: c.title, rules: c.rules })),
    set_aside: Object.entries(approvals).filter(([id, a]) => a.decision === "set_aside" && !gatedIds.includes(id)).map(([id]) => id),
    rules_without_check: rulesWithoutCheck,
  });
  setState(config, order, "testing", "approval", `build ${version} passed, but no passing check shows it moving money or changing anything; read ${file}, then run: npm run approve -- ${order.product_id} (r = release, b = rebuild)`);
  const deadline = Date.now() + config.approvalWaitMs;
  while (Date.now() < deadline) {
    config.guard.mayContinue(order.run_id);
    const answer = releaseDecision(file, version);
    if (answer) {
      config.log(`order ${order.order_id}: build ${version}: ${answer.decision === "rebuild" ? "a person asked for a rebuild" : "a person released it"}`);
      if (answer.decision === "release") return null;
      return `A person reviewing build ${version} asked for a rebuild: no check proved that the app ever moves money or changes anything, and an app that does nothing would have passed. ` +
        `Make sure every rule that refunds, credits, changes a box or requests an approval really calls that tool, reading the customer's text and the order and payment data correctly (AGENTS.md rules 2 and 5). ` +
        `Their reason: ${answer.reason ?? "none given"}`;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  config.log(`order ${order.order_id}: no answer about releasing ${version} in time; it is released`);
  return null;
}

async function askAboutStuckCheck(order: Order, config: PipelineConfig, c: CheckCase | undefined, errors: string[], warnings: string[], root: string, approvalsFile: string): Promise<boolean> {
  if (!c) return false;
  const file = join(root, "stuck.json");
  askStuck(file, c, errors, warnings);
  setState(config, order, "testing", "approval", `check ${c.id} keeps failing (two builds in a row); read ${file}, then run: npm run approve -- ${order.product_id} (keep it or set it aside)`);
  const deadline = Date.now() + config.approvalWaitMs;
  while (Date.now() < deadline) {
    config.guard.mayContinue(order.run_id);
    const decision = stuckDecision(file, c);
    if (decision) {
      config.log(`order ${order.order_id}: check ${c.id}: ${decision === "set_aside" ? "set aside by a person" : "kept by a person"}`);
      return decision === "set_aside" && setAsideIds([c], approvalsFile).includes(c.id);
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
  config.log(`order ${order.order_id}: no answer about check ${c.id} in time; it is kept`);
  return false;
}

const CHANGE_RULES = `You update a mold (the description an app is built from) for a change order from the client.
Return the whole mold as JSON, in the same shape as the one you are given, with every rule, decision and success measure that the change does not touch kept exactly as it is.
Rules the change adds or alters get the source {"kind":"request"}. Keep rule ids stable; a new rule gets a new id. Say in "summary" what changed.
Reply with JSON only: {"mold": {...}, "summary": "..."}.`;

// The change order's text, applied to the mold by a model. The result must still be a valid mold.
export async function updateMold(mold: Mold, conversation: QA[], order: Pick<Order, "order_id" | "request_text" | "virtual_now">, writer: ChatFn): Promise<{ mold: Mold; usage: Usage }> {
  let usage = NO_USAGE;
  let feedback = "";
  for (let attempt = 1; attempt <= 2; attempt++) {
    const reply = await writer([
      { role: "system", content: CHANGE_RULES },
      { role: "user", content: `Mold:\n${JSON.stringify(mold)}\n\nChange order ${order.order_id} (virtual time ${order.virtual_now}):\n${order.request_text}${feedback}` },
    ], { json: true });
    usage = addUsage(usage, reply.usage);
    const raw = parseJsonReply(reply.text) as { mold?: unknown; summary?: string };
    const parsed = Mold.safeParse({ ...(raw.mold as object), product_id: mold.product_id, client_name: mold.client_name, version: mold.version + 1,
      changes: [...mold.changes, { order_id: order.order_id, summary: String(raw.summary ?? order.request_text).slice(0, 500) }] });
    if (parsed.success) {
      const problems = moldProblems(parsed.data, conversation);
      if (!problems.length) {
        ensureContractKinds(parsed.data, undefined, mold.delivery_kinds.map((d) => d.kind)); // a change keeps every contract kind it had, and its rule (G65, P118)
        return { mold: parsed.data, usage };
      }
      feedback = `\n\nYour last answer had these problems; fix them: ${problems.join("; ")}`;
    } else feedback = `\n\nYour last answer was not a valid mold: ${parsed.error.message.slice(0, 800)}`;
  }
  throw new Error("the updated mold was not valid twice");
}

// A commit in the product folder's own git repository, when there is no bot to push it.
async function localCommit(dir: string, message: string): Promise<string> {
  const git = (args: string[]) => gitAsync(dir, ["-c", "user.name=delivery-harness", "-c", "user.email=delivery-harness@localhost", ...args]);
  if (!existsSync(join(dir, ".git"))) await git(["init", "-q", "-b", "main"]);
  writeFileSync(join(dir, ".gitignore"), ["data/", "node_modules/", "FEEDBACK.md", ".env", ""].join("\n"));
  await git(["add", "-A"]);
  await git(["commit", "-q", "--allow-empty", "-m", message]);
  return git(["rev-parse", "HEAD"]);
}
