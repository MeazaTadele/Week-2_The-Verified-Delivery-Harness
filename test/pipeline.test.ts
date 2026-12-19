// The whole pipeline, end to end, against our own practice world (made-up client Copperleaf Books):
// order -> discovery -> mold -> examiner -> Meaza's approval -> build loop (gate on a stand-in
// world) -> deploy against the live copy -> mark_build_complete; then a change order -> 1.1.0
// switched in while 1.0.0 is retired -> report_change_live.
//
// The models are scripted, and the build is faked by copying a correct app (test/fixtures/
// copperleaf-app), so the test needs no network. The real build loop is tested in build-loop tests
// and the trial runs (records/build-trial/).

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startPracticeWorld } from "../src/practice-world/world.ts";
import { copperleaf } from "../src/practice-world/scenario.ts";
import { runOrder, type PipelineConfig } from "../src/pipeline.ts";
import { Store, type Order } from "../src/store.ts";
import { Traffic } from "../src/traffic.ts";
import { Deployer } from "../src/deploy.ts";
import { Ledger } from "../src/ledger.ts";
import { Guard } from "../src/guard.ts";
import { approve } from "../src/check-review.ts";
import { loadCases } from "../src/checks/case.ts";
import type { ChatFn } from "../src/llm.ts";
import type { buildLoop } from "../src/build-loop.ts";

const work = mkdtempSync(join(tmpdir(), "pipeline-"));
const PORT = 18877;
const world = startPracticeWorld({ port: PORT, factoryToken: "factory", appToken: "app", scenario: copperleaf, virtualNow: "2026-12-13T10:00:00Z" });
after(() => world.close());

const usage = { input_tokens: 100, output_tokens: 10 };
const scripted = (replies: unknown[]): ChatFn => {
  let i = 0;
  return async (messages) => {
    // The agreement filter's calls (src/agreement.ts) get an empty prediction list: no votes, so
    // every check is kept and the scripted replies stay in order for the examiner itself.
    if (String(messages[0]?.content).startsWith("You check test cases")) return { text: JSON.stringify({ predictions: [] }), usage };
    return { text: JSON.stringify(replies[i++] ?? { done: true }), usage };
  };
};

const rules = [
  { id: "P1", text: "Damaged on arrival, reported within 14 days of delivery (day 0): full refund.", source: { kind: "answer", persona_id: "lena", question_n: 1 } },
  { id: "P3", text: "Anything else: reply that it cannot be refunded and hand to a person.", source: { kind: "answer", persona_id: "lena", question_n: 1 } },
];
const mold1 = { purpose: "Refund books damaged on arrival.", rules, delivery_kinds: [{ kind: "ticket.created", meaning: "payload {ticket_id}" }] };
const mold2 = { ...mold1, rules: [...rules, { id: "P6", text: "Replies are signed 'Copperleaf Books'.", source: { kind: "request" } }] };

// Checks in the stand-in world's format: what the reading tools answer, and what must happen.
const ticket = (id: string, body: string) => ({ tool: "tickets_get", match: { ticket_id: id }, result: { ticket_id: id, order_id: `o-${id}`, body, customer_email: "r@example.test", status: "new" } });
const order = (id: string, delivered: string, paid: number) => ({ tool: "payments_get_order", match: { order_id: id }, result: { order_id: id, delivered_on: delivered, lines: [{ line_id: "l1", price_paid: paid, refunded: 0 }] } });
const cases = [
  {
    id: "small-refund", title: "Damaged, $12.99, day 3: refund", rules: ["P1"], money: true,
    fixtures: { responses: [ticket("t1", "The book arrived damaged."), order("o-t1", "2026-12-10", 12.99)] },
    steps: [{ kind: "ticket.created", payload: { ticket_id: "t1" }, virtual_now: "2026-12-13T10:00:00Z", expect_status: "handled" }],
    expect: [{ tool: "payments_refund", match: { amount: 12.99 }, times: 1 }],
  },
  {
    id: "not-damaged", title: "Changed mind: no refund, to a person", rules: ["P3"], money: false,
    fixtures: { responses: [ticket("t2", "I changed my mind."), order("o-t2", "2026-12-10", 20)] },
    steps: [{ kind: "ticket.created", payload: { ticket_id: "t2" }, virtual_now: "2026-12-13T10:00:00Z", expect_status: "handled" }],
    expect: [{ tool: "payments_refund", match: {}, times: 0 }, { tool: "tickets_set_status", match: { status: "with_person" }, times: 1 }],
  },
];

// The fake build: a correct app copied into the product folder, then the real deploy, practice
// run and gate that the pipeline handed in.
let builds = 0;
const fakeBuild: typeof buildLoop = async (o) => {
  builds++;
  cpSync("test/fixtures/copperleaf-app/server.mjs", join(o.dir, "server.mjs"));
  cpSync("test/fixtures/copperleaf-app/package.json", join(o.dir, "package.json"));
  const version = `${o.versionPrefix}-1`;
  const app = await o.deploy(version);
  await o.practice(app, version);
  const gate = await o.gate(app, version);
  app.stop();
  const record = { attempt: 1, version, model: "fake", build_seconds: 1, build: [], problems: [], practice: [], practice_problems: [], practice_misses: [], gate, kept_as_best: true };
  return { attempts: [record], best: record, released: gate.verdict === "release" };
};

const store = new Store(join(work, "store"));
const traffic = new Traffic();
const deployer = new Deployer(store, traffic, { logsDir: join(work, "logs"), healthTimeoutMs: 15_000, drainTimeoutMs: 500 });
after(() => deployer.stopAll());
const logs: string[] = [];
const config: PipelineConfig = {
  dataDir: work, store, deployer, ledger: new Ledger(join(work, "ledger"), {}), guard: new Guard(5, work),
  models: {
    questioner: scripted([{ persona_id: "lena", question: "When do damaged books get a refund?" }, { done: true, why: "enough" }]),
    moldWriter: scripted([mold1, { mold: mold2, summary: "replies are signed" }]),
    examiner: scripted([{ cases, samples: [{ ...cases[1], id: "changed-mind-2" }] }, { cases, samples: [{ ...cases[1], id: "changed-mind-3" }] }]),
  },
  modelNames: { discovery: "scripted", examiner: "scripted" },
  judgeUrl: "http://127.0.0.1:9", home: null, maxQuestions: 5, maxAttempts: 1, approvalWaitMs: 20_000,
  log: (m) => logs.push(m), buildLoop: fakeBuild,
};

// Meaza's approval, done by the test as soon as the money checks are written.
const approver = setInterval(() => {
  for (const v of ["mold-v1", "mold-v2"]) {
    const dir = join(work, "checks", "copperleaf", v, "cases");
    if (existsSync(dir)) approve(loadCases(dir), ["small-refund", "not-damaged"], "test", join(work, "checks", "copperleaf", "approvals.json"));
  }
}, 200);
after(() => clearInterval(approver));

const newOrder = (kind: "new_product" | "change", id: string, text: string): Order => ({
  order_id: id, run_id: "run-1", kind, product_id: "copperleaf", client_name: "Copperleaf Books", request_text: text,
  world: { mcp_url: `http://localhost:${PORT}/mcp`, factory_token: "factory", app_token: "app" }, virtual_now: "2026-12-13T09:00:00Z",
  received_at: new Date().toISOString(), state: "queued", stage: "", note: "", release: null,
});

test("a new order runs to a live 1.0.0 and mark_build_complete", async () => {
  const o = newOrder("new_product", "ord-1", "Refunds for damaged books.");
  await runOrder(o, config);
  assert.equal(o.state, "live", `${o.stage}: ${o.note}\n${logs.join("\n")}`);
  assert.equal(store.live.get("copperleaf")?.version, "1.0.0");
  const record = await (await fetch(`http://localhost:${PORT}/admin/record`)).json();
  assert.equal(record.releases.length, 1);
  assert.equal(record.releases[0].release.version, "1.0.0");
  assert.equal(record.releases[0].release.product_id, "copperleaf");
  // The checks stay outside the product folder the builder works in.
  assert.ok(existsSync(join(work, "checks", "copperleaf", "mold-v1", "cases", "small-refund.json")));
  assert.ok(!existsSync(join(work, "products", "copperleaf", "code", "cases")));
  // The examiner's practice sample is shown to the builder; the checks themselves are not.
  const split = JSON.parse(readFileSync(join(work, "checks", "copperleaf", "mold-v1", "split.json"), "utf8"));
  assert.deepEqual(split.visible, ["sample-changed-mind-2", "sample-contract-daily-summary-is-handled", "sample-contract-weekly-report-is-handled", "sample-contract-packing-report-is-handled"]);
  assert.deepEqual(split.hidden.sort(), ["contract-daily-summary-is-handled", "contract-packing-report-is-handled", "contract-weekly-report-is-handled", "not-damaged", "small-refund"]);
  // Every stage wrote a ledger line.
  const stages = readFileSync(join(work, "ledger", "copperleaf.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l).stage);
  for (const s of ["discovery", "examiner", "implement", "deploy"]) assert.ok(stages.includes(s), `no ${s} in ${stages}`);
});

test("the live version answers a delivery against the live copy of the world", async () => {
  await fetch(`http://localhost:${PORT}/admin/seed?copy=live`, {
    method: "POST",
    body: JSON.stringify({ tickets: [{ ticket_id: "L1", order_id: "LO1", body: "arrived damaged", customer_email: "x@example.test", status: "new" }], orders: [{ order_id: "LO1", customer_email: "x@example.test", delivered_on: "2026-12-12", lines: [{ line_id: "l1", item: "Book", price_paid: 9.5, refunded: 0 }] }] }),
  });
  const live = store.live.get("copperleaf")!;
  const answer = await (await fetch(`${live.url}/deliver`, { method: "POST", body: JSON.stringify({ request_id: "q1", kind: "ticket.created", virtual_now: "2026-12-13T10:00:00Z", payload: { ticket_id: "L1" } }) })).json();
  assert.equal(answer.status, "handled");
});

test("a change order builds 1.1.0, switches traffic to it and reports it live", async () => {
  const o = newOrder("change", "chg-1", "Sign every reply 'Copperleaf Books'.");
  await runOrder(o, config);
  assert.equal(o.state, "live", `${o.stage}: ${o.note}\n${logs.join("\n")}`);
  assert.equal(store.live.get("copperleaf")?.version, "1.1.0");
  const record = await (await fetch(`http://localhost:${PORT}/admin/record`)).json();
  assert.deepEqual(record.changes.map((c: { order_id: string; version: string }) => [c.order_id, c.version]), [["chg-1", "1.1.0"]]);
  assert.equal(builds, 2);
  const state = JSON.parse(readFileSync(join(work, "products", "copperleaf", "state.json"), "utf8"));
  assert.equal(state.mold.version, 2);
  assert.deepEqual(state.mold.changes.map((c: { order_id: string }) => c.order_id), ["chg-1"]);
  await new Promise((r) => setTimeout(r, 1000)); // the old version is retired once it has no deliveries
  assert.equal(deployer.isRunning("copperleaf", "1.0.0"), false);
});

test("an order whose build never passes ends failed, with the reason", async () => {
  const failing: PipelineConfig = { ...config, buildLoop: async () => ({ attempts: [], best: null, released: false }), models: { ...config.models, moldWriter: scripted([{ mold: mold2, summary: "x" }]), examiner: scripted([{ cases, samples: [{ ...cases[1], id: "changed-mind-4" }] }]) } };
  const o = newOrder("change", "chg-2", "Another change.");
  await runOrder(o, failing);
  assert.equal(o.state, "failed");
  assert.match(o.note, /no build passed the gate/);
  assert.equal(store.live.get("copperleaf")?.version, "1.1.0"); // the live version keeps serving
});

test("a new run of the same product stops the earlier run's live version before releasing (P101, G86)", async () => {
  // Practice run 8: the relay restarted the earlier run's 1.0.0, then the new 1.0.0 could not
  // replace its release folder on Windows (EPERM), and the order failed after a passing gate.
  const second: PipelineConfig = {
    ...config,
    models: {
      questioner: scripted([{ persona_id: "lena", question: "When do damaged books get a refund?" }, { done: true, why: "enough" }]),
      moldWriter: scripted([mold1]),
      examiner: scripted([{ cases, samples: [{ ...cases[1], id: "changed-mind-5" }] }]),
    },
  };
  const o = { ...newOrder("new_product", "ord-1", "Refunds for damaged books."), run_id: "run-2" };
  await runOrder(o, second);
  assert.equal(o.state, "live", `${o.stage}: ${o.note}\n${logs.slice(-15).join("\n")}`);
  assert.equal(store.live.get("copperleaf")?.version, "1.0.0");
  assert.equal(deployer.isRunning("copperleaf", "1.1.0"), false, "the earlier run's version is stopped");
  assert.ok(logs.some((l) => /stopped copperleaf 1\.1\.0 from an earlier run/.test(l)));
  const [stamp] = readdirSync(join(work, "archive", "copperleaf")).filter((d) => d.endsWith("before-run-2"));
  assert.ok(existsSync(join(work, "archive", "copperleaf", stamp, "releases", "1.1.0")), "its release folder is archived, not deleted");
});

test("a restart in the same run keeps discovery's rules, the checks and the approvals, and only builds again (P127, G112)", async () => {
  // Larkspur run 2: a Sim Hours outage restarted the relay mid-build; the order started over, its
  // checks and Meaza's approvals were moved to archive/, and the run ran out of time.
  const never = (async () => { throw new Error("must not be called when an order resumes"); }) as unknown as ChatFn;
  const resumed: PipelineConfig = { ...config, models: { questioner: never, moldWriter: never, examiner: never } };
  const archivedBefore = readdirSync(join(work, "archive", "copperleaf")).length;
  const start = logs.length;
  const o = { ...newOrder("new_product", "ord-1", "Refunds for damaged books."), run_id: "run-2" };
  await runOrder(o, resumed);
  const mine = logs.slice(start);
  assert.equal(o.state, "live", `${o.stage}: ${o.note}\n${logs.slice(-15).join("\n")}`);
  assert.ok(mine.some((l) => /resume: discovery already finished in this run/.test(l)), mine.join("\n"));
  assert.ok(mine.some((l) => /resume: reusing 5 checks written before the restart/.test(l)), mine.join("\n"));
  assert.ok(!mine.some((l) => /waiting for Meaza to approve/.test(l)), `approvals already given still hold:\n${mine.join("\n")}`);
  assert.equal(readdirSync(join(work, "archive", "copperleaf")).length, archivedBefore, "nothing moved to archive/");
});

test("GitHub not answering does not fail the order: it goes on without a repository (P131)", async () => {
  const down = { bot: async () => { throw new Error("fetch failed"); }, ensureRepo: async () => { throw new Error("fetch failed"); }, openIssue: async () => { throw new Error("fetch failed"); } } as unknown as PipelineConfig["home"];
  const noGitHub: PipelineConfig = {
    ...config,
    home: down,
    models: {
      questioner: scripted([{ persona_id: "lena", question: "When do damaged books get a refund?" }, { done: true, why: "enough" }]),
      moldWriter: scripted([mold1]),
      examiner: scripted([{ cases, samples: [{ ...cases[1], id: "changed-mind-6" }] }]),
    },
  };
  const start = logs.length;
  const o = { ...newOrder("new_product", "ord-1", "Refunds for damaged books."), run_id: "run-3" };
  await runOrder(o, noGitHub);
  const mine = logs.slice(start);
  assert.equal(o.state, "live", `${o.stage}: ${o.note}\n${mine.join("\n")}`);
  assert.ok(mine.some((l) => /GitHub did not answer/.test(l)), mine.join("\n"));
});
