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
import { build, prepareProductDir, toolsMarkdown, deliveriesMarkdown } from "../src/builder.ts";
import { startJudge, type Judgement } from "../src/judge.ts";
import { geminiNative, chain } from "../src/llm.ts";
import { readFileSync } from "node:fs";
import { loadCases } from "../src/checks/case.ts";
import { runGate, type CaseResult } from "../src/gate.ts";
import { gateFeedback, type FeedbackLevel } from "../src/feedback.ts";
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

// Sample data in the practice copy, so the agent can look at real shapes with world_read.
const sample = JSON.parse(readFileSync(join(ROOT, "test/fixtures/copperleaf-checks/approval-then-refund.json"), "utf8")).fixtures;
await fetch("http://localhost:18801/admin/seed?copy=practice", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(sample) });
const examples = `\nSample data on the practice copy: ticket \`${sample.tickets[0].ticket_id}\`, order \`${sample.orders[0].order_id}\`.\n`;
prepareProductDir(productDir, { mold: moldMarkdown(mold), worldTools: toolsMarkdown(tools), deliveries: deliveriesMarkdown(mold.delivery_kinds) + examples });
// Build → gate → (if blocked) tell the builder which rules failed → build again, up to MAX_ATTEMPTS.
const MAX_ATTEMPTS = Number(process.env.MAX_ATTEMPTS ?? 3);
const LEVEL = (process.argv[2] === "full" ? "full" : "rules") as FeedbackLevel;
const judgements: Judgement[] = [];
const judge = await startJudge({
  chat: chain([{ name: "gemini-3.5-flash-lite", chat: geminiNative("gemini-3.5-flash-lite", 1024) }, { name: "gemini-3.1-flash-lite", chat: geminiNative("gemini-3.1-flash-lite", 1024) }]),
  onJudgement: (j) => judgements.push(j),
});
type Attempt = { attempt: number; model: string; build_seconds: number; runs: unknown[]; problems: string[]; gate: { verdict: string; passed: number; total: number; cases: unknown[] } | null };
const attempts: Attempt[] = [];
let feedback: string | undefined;
for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
  const t0 = Date.now();
  const result = await build({ dir: productDir, agentDir: join(work, "pi-agent"), feedback, worldRead: { url: "http://localhost:18801/mcp", token: "f" }, log: console.log });
  const buildSeconds = (Date.now() - t0) / 1000;
  writeFileSync(join(work, `transcript-${attempt}.jsonl`), result.runs.map((r) => r.transcript).join(""));
  console.log(`attempt ${attempt}: built with ${result.model} in ${buildSeconds}s; problems: ${result.problems.join("; ") || "none"}`);
  const entry: Attempt = {
    attempt, model: result.model, build_seconds: buildSeconds, problems: result.problems, gate: null,
    runs: result.runs.map((r) => ({ model: r.model, exit: r.exitCode, unavailable: r.unavailable, error: r.error?.slice(0, 300) ?? null, tool_calls: r.toolCalls, blocked_calls: r.blockedCalls, usage: r.usage, list_price_usd: r.listPriceUsd })),
  };
  attempts.push(entry);
  if (result.model === "none") break; // every model busy: trying again now would fail the same way
  let failed: CaseResult[] = [];
  if (!result.problems.length) {
    const deployer = new Deployer(new Store(join(work, `store-${attempt}`)), new Traffic(), { logsDir: join(work, "logs"), healthTimeoutMs: 15_000, drainTimeoutMs: 1000 });
    try {
      // (The gate resets and reseeds the practice world before every case, so attempts cannot affect each other.)
      const app = await deployer.start("copperleaf", `try-${attempt}`, productDir, { WORLD_MCP_URL: "http://localhost:18801/mcp", APP_TOKEN: "f", APP_VERSION: `try-${attempt}`, JUDGE_URL: judge.url });
      const record = await runGate({
        product_id: "copperleaf", version: `try-${attempt}`, cases: loadCases(join(ROOT, "test/fixtures/copperleaf-checks")), ruleIds: mold.rules.map((r) => r.id),
        appUrl: app.url, worldUrl: "http://localhost:18801", generatedDir: join(work, `generated-${attempt}`), recordsDir: join(work, "gate"), moneyRepeats: 2,
      });
      const passed = record.cases.filter((c) => c.passed).length;
      entry.gate = { verdict: record.verdict, passed, total: record.cases.length, cases: record.cases.map((c) => ({ id: c.id, rules: c.rules, passed: c.passed, errors: c.errors.map((e) => e.slice(0, 300)) })) };
      console.log(`attempt ${attempt}: gate ${record.verdict} (${passed}/${record.cases.length} checks passed)`);
      for (const c of record.cases) if (!c.passed) console.log(`  failed ${c.id} (${c.rules.join(", ")}): ${c.errors[0]?.slice(0, 200)}`);
      if (record.verdict === "release") break;
      failed = record.cases.filter((c) => !c.passed);
    } finally {
      deployer.stopAll();
    }
  }
  feedback = failed.length
    ? gateFeedback(failed, LEVEL)
    : `# What failed on the last attempt\n\nThe app did not start or did not load:\n\n${result.problems.map((p) => `- ${p}`).join("\n")}\n`;
}
world.close();
judge.server.close();

mkdirSync(join(ROOT, "records/build-trial"), { recursive: true });
writeFileSync(join(ROOT, "records/build-trial", `${stamp}.json`), JSON.stringify({
  product: "copperleaf (made-up practice client)",
  feedback_level: LEVEL,
  max_attempts: MAX_ATTEMPTS,
  attempts,
  judgements: judgements.map((j) => ({ question: j.question, answer: j.answer, model: j.model, usage: j.usage, seconds: j.seconds })),
}, null, 2) + "\n");
