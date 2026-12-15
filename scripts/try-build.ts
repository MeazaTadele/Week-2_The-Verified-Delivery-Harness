// A full trial of the implement stage on the made-up practice client (Copperleaf Books):
// Pi writes the product from the template and the mold, the app is started like any version,
// and the gate runs the hidden Copperleaf checks against it. Nothing from Halden or Friday.
//
// Run: node scripts/try-build.ts
// Result: records/build-trial/<time>.json (model, tokens, gate verdict per check). The product
// folder and Pi's transcript stay in runtime/try-build/<time>/ (not committed).

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startPracticeWorld } from "../src/practice-world/world.ts";
import { copperleaf } from "../src/practice-world/scenario.ts";
import { connectWorld } from "../src/world-client.ts";
import { moldMarkdown, type Mold } from "../src/mold.ts";
import { prepareProductDir, toolsMarkdown, deliveriesMarkdown } from "../src/builder.ts";
import { startJudge, type Judgement } from "../src/judge.ts";
import { geminiNative, chain, openAiCompatible } from "../src/llm.ts";
import { readFileSync } from "node:fs";
import { loadCases } from "../src/checks/case.ts";
import { runGate } from "../src/gate.ts";
import { type FeedbackLevel } from "../src/feedback.ts";
import { buildLoop } from "../src/build-loop.ts";
import { practiceFromDeliveries } from "../src/practice-run.ts";
import { Deployer } from "../src/deploy.ts";
import { Store } from "../src/store.ts";
import { Traffic } from "../src/traffic.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
process.env.GEMINI_API_KEY ??= "dummy-replaced-by-proxy";
process.env.NVIDIA_API_KEY ??= "dummy-replaced-by-proxy";
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const work = join(ROOT, "runtime/try-build", stamp);
const productDir = join(work, "product");

const mold: Mold = {
  product_id: "copperleaf", version: 1, client_name: copperleaf.client_name, purpose: "Handle refund tickets for books damaged in the post.",
  rules: [
    { id: "P1", text: "A book damaged on arrival and reported within 14 days of delivery gets a full refund of what is left to refund on the order. Delivery day is day 0, so day 14 is inside and day 15 is outside.", source: { kind: "answer", persona_id: "lena", question_n: 1 } },
    { id: "P2", text: "A refund above $50 waits for approval in #approvals (chat_request_approval) and the delivery is answered deferred; the refund is made when an approval.decided delivery with approved true arrives. $50 exactly does not wait.", source: { kind: "answer", persona_id: "lena", question_n: 2 } },
    { id: "P3", text: "Anything else: reply that it cannot be refunded and set the ticket status to with_person. No refund.", source: { kind: "answer", persona_id: "lena", question_n: 3 } },
    { id: "P4", text: "Every refund uses an idempotency key; the same approval arriving twice refunds once.", source: { kind: "answer", persona_id: "omar", question_n: 4 } },
    // P5 was missing from this made-up mold while the check "damaged-small-refund" expected it:
    // the first trial builds were blocked by a check that tested a rule nobody stated (C8).
    { id: "P5", text: "Every reply to a customer names the rule it rests on, for example \"(P1)\".", source: { kind: "answer", persona_id: "lena", question_n: 5 } },
  ],
  decisions: [], success: [], services: [], open_questions: [], changes: [],
  delivery_kinds: [
    { kind: "ticket.created", meaning: "payload {ticket_id}; the app reads the ticket with tickets_get and its order with payments_get_order" },
    { kind: "approval.decided", meaning: "payload {ticket_id, approved: true|false}" },
  ],
} as Mold;

const world = startPracticeWorld({ port: 18801, factoryToken: "f", appToken: "a", scenario: copperleaf, virtualNow: "2026-12-13T10:00:00Z" });
const w = await connectWorld("http://localhost:18801/mcp", "f");
const tools = await w.tools();
await w.close();

// Sample data on the practice copy, for world_read and the practice run. Not any check's situation (G31).
const practice = JSON.parse(readFileSync(join(ROOT, "test/fixtures/copperleaf-practice.json"), "utf8"));
const seedPractice = () => fetch("http://localhost:18801/admin/seed?copy=practice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(practice.fixtures) }).then(() => {});
await seedPractice();
const examples = `\nSample data on the practice copy: tickets ${practice.fixtures.tickets.map((t: { ticket_id: string }) => `\`${t.ticket_id}\``).join(", ")}; orders ${practice.fixtures.orders.map((o: { order_id: string }) => `\`${o.order_id}\``).join(", ")}.\n`;
prepareProductDir(productDir, { mold: moldMarkdown(mold), worldTools: toolsMarkdown(tools), deliveries: deliveriesMarkdown(mold.delivery_kinds) + examples });

const LEVEL = (process.argv[2] === "full" ? "full" : "rules") as FeedbackLevel;
const judgements: Judgement[] = [];
const judge = await startJudge({
  // The judge's models are still an open decision; for the trial, the builder's chain order with NVIDIA last (P31).
  // Each call has a short timeout (10 s, 10 s, 12 s) so one slow model cannot use up the app's 45 s.
  chat: chain([
    { name: "gemini-3.5-flash-lite", chat: geminiNative("gemini-3.5-flash-lite", 1024, 10_000) },
    { name: "gemini-3.1-flash-lite", chat: geminiNative("gemini-3.1-flash-lite", 1024, 10_000) },
    { name: "nemotron-3.5-lightning", chat: openAiCompatible({ base_url: "https://integrate.api.nvidia.com/v1", api_key_env: "NVIDIA_API_KEY", model: "nvidia/nemotron-3.5-lightning-30b-a3b", max_output_tokens: 1024, timeout_ms: 12_000 }) },
  ]),
  onJudgement: (j) => judgements.push(j),
});
const deployer = new Deployer(new Store(join(work, "store")), new Traffic(), { logsDir: join(work, "logs"), healthTimeoutMs: 15_000, drainTimeoutMs: 1000 });
const loop = await buildLoop({
  dir: productDir, agentDir: join(work, "pi-agent"), maxAttempts: Number(process.env.MAX_ATTEMPTS ?? 3), versionPrefix: "try",
  worldRead: { url: "http://localhost:18801/mcp", token: "f" },
  // The gate resets the practice world for each check, so the sample data is put back before each practice run.
  practice: (app, tag) => practiceFromDeliveries({
    appUrl: app.url, dataDir: app.dataDir, deliveries: practice.deliveries, tag,
    before: async () => { await fetch("http://localhost:18801/admin/reset?copy=practice", { method: "POST" }); await seedPractice(); },
  }),
  deploy: async (version) => {
    const app = await deployer.start("copperleaf", version, productDir, { WORLD_MCP_URL: "http://localhost:18801/mcp", APP_TOKEN: "f", APP_VERSION: version, JUDGE_URL: judge.url });
    return { url: app.url, dataDir: app.dataDir, stop: () => deployer.stop("copperleaf", version) };
  },
  gate: async (app, version) => {
    const record = await runGate({
      product_id: "copperleaf", version, cases: loadCases(join(ROOT, "test/fixtures/copperleaf-checks")), ruleIds: mold.rules.map((r) => r.id),
      appUrl: app.url, worldUrl: "http://localhost:18801", generatedDir: join(work, `generated-${version}`), recordsDir: join(work, "gate"), moneyRepeats: 2,
    });
    for (const c of record.cases) if (!c.passed) console.log(`  failed ${c.id} (${c.rules.join(", ")}): ${c.errors[0]?.slice(0, 200)}`);
    const failed = record.cases.filter((c) => !c.passed);
    return { verdict: record.verdict, passed: record.cases.length - failed.length, total: record.cases.length, failed, cases: record.cases };
  },
  feedbackLevel: LEVEL, log: console.log,
});
deployer.stopAll();
console.log(`result: ${loop.released ? "released" : "not released"}; best attempt ${loop.best?.attempt ?? "none"} (${loop.best?.gate?.passed ?? 0}/${loop.best?.gate?.total ?? 0})`);
world.close();
judge.server.close();

mkdirSync(join(ROOT, "records/build-trial"), { recursive: true });
writeFileSync(join(ROOT, "records/build-trial", `${stamp}.json`), JSON.stringify({
  product: "copperleaf (made-up practice client)",
  feedback_level: LEVEL,
  released: loop.released,
  best_attempt: loop.best?.attempt ?? null,
  attempts: loop.attempts.map((a) => ({
    ...a,
    build: a.build.map((r) => ({ model: r.model, exit: r.exitCode, unavailable: r.unavailable, error: r.error?.slice(0, 300) ?? null, tool_calls: r.toolCalls, blocked_calls: r.blockedCalls, usage: r.usage, list_price_usd: r.listPriceUsd })),
    practice: a.practice.map((l) => ({ request_id: l.request_id, kind: l.delivery.kind, http_status: l.http_status, answer: l.answer, error: l.error, calls: l.calls.map((c) => ({ tool: c.tool, ok: c.ok, error: c.error })) })),
  })),
  judgements: judgements.map((j) => ({ question: j.question, answer: j.answer, model: j.model, usage: j.usage, seconds: j.seconds })),
}, null, 2) + "\n");
