// Examiner trial: how well does each candidate examiner model write checks?
// Information for Meaza's open decision on the examiner's size (D9), not the decision itself.
//
// For each model, several times: the examiner writes checks for the made-up Copperleaf mold,
// then the gate runs them against the practice app we know follows that mold. A check that
// fails against a correct app is a wrong check. Results go to records/examiner-trial/.
//
// Run: node scripts/examiner-trial.ts [runs per model, default 3]
// Needs GROQ_API_KEY (or a proxy that adds it).
import { fileURLToPath } from "node:url";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const R = fileURLToPath(new URL("../", import.meta.url));
const RUNS = Number(process.argv[2] ?? 3);
const PAUSE_MS = 65_000;
const { startPracticeWorld } = await import(R + "src/practice-world/world.ts");
const { copperleaf } = await import(R + "src/practice-world/scenario.ts");
const { connectWorld } = await import(R + "src/world-client.ts");
const { examine } = await import(R + "src/examiner.ts");
const { openAiCompatible } = await import(R + "src/llm.ts");
const { runGate } = await import(R + "src/gate.ts");
const { Deployer } = await import(R + "src/deploy.ts");
const { Store } = await import(R + "src/store.ts");
const { Traffic } = await import(R + "src/traffic.ts");

process.env.GROQ_API_KEY ??= "dummy-replaced-by-proxy";
const world = startPracticeWorld({ port: 18799, factoryToken: "f", appToken: "a", scenario: copperleaf, virtualNow: "2026-12-13T10:00:00Z" });
const w = await connectWorld("http://localhost:18799/mcp", "f");
const tools = (await w.tools()).filter((t) => !["ask_person", "mark_build_complete", "report_change_live", "practice_reset", "view"].includes(t.name));
await w.close();
const mold = {
  product_id: "copperleaf", version: 1, client_name: "Copperleaf Books", purpose: "Handle refund tickets for books damaged in the post.",
  rules: [
    { id: "P1", text: "A book damaged on arrival and reported within 14 days of delivery gets a full refund of what is left to refund on the order. Delivery day is day 0, so day 14 is inside and day 15 is outside.", source: { kind: "answer", persona_id: "lena", question_n: 1 } },
    { id: "P2", text: "A refund above $50 waits for approval in #approvals (chat_request_approval) and the delivery is answered deferred; the refund is made when an approval.decided delivery with approved true arrives. $50 exactly does not wait.", source: { kind: "answer", persona_id: "lena", question_n: 2 } },
    { id: "P3", text: "Anything else: reply that it cannot be refunded and set the ticket status to with_person. No refund.", source: { kind: "answer", persona_id: "lena", question_n: 3 } },
    { id: "P4", text: "Every refund uses an idempotency key; the same approval arriving twice refunds once.", source: { kind: "answer", persona_id: "omar", question_n: 4 } },
  ],
  decisions: [], success: [], services: [], open_questions: [], changes: [],
  delivery_kinds: [
    { kind: "ticket.created", meaning: "payload {ticket_id}; the app reads the ticket with tickets_get and its order with payments_get_order" },
    { kind: "approval.decided", meaning: "payload {ticket_id, approved: true|false}" },
  ],
};
const fixturesFormat = `fixtures is {"orders":[{"order_id","customer_email","delivered_on":"YYYY-MM-DD","lines":[{"line_id","item","price_paid","refunded"}]}],"tickets":[{"ticket_id","customer_email","order_id","body","status":"new"}]}. A damaged book's ticket body says it arrived damaged. virtual_now is an ISO time.`;

const APP = R + "test/fixtures/copperleaf-app";
const work = mkdtempSync(join(tmpdir(), "trial-"));
const deployer = new Deployer(new Store(join(work, "s")), new Traffic(), { logsDir: join(work, "l"), healthTimeoutMs: 10000, drainTimeoutMs: 1000 });
const app = await deployer.start("copperleaf", "v1", APP, { WORLD_MCP_URL: "http://localhost:18799/mcp", APP_TOKEN: "f" });

const results: unknown[] = [];
for (const model of ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]) {
  for (let run = 1; run <= RUNS; run++) {
    // Groq's free tier limits tokens per minute; one call uses most of it, so wait between calls.
    if (results.length) await new Promise((r) => setTimeout(r, PAUSE_MS));
    const t0 = Date.now();
    try {
      const dir = join(work, model, String(run));
      const r = await examine({ mold: mold as never, tools, fixturesFormat, examiner: openAiCompatible({ base_url: "https://api.groq.com/openai/v1", api_key_env: "GROQ_API_KEY", model, max_output_tokens: 8192 }), storeDir: dir });
      const gate = await runGate({ product_id: "copperleaf", version: "v1", cases: r.cases, ruleIds: mold.rules.map((x) => x.id), appUrl: app.url, worldUrl: "http://localhost:18799", generatedDir: join(dir, "gen"), recordsDir: join(dir, "rec"), moneyRepeats: 1 });
      results.push({
        model, run, seconds: (Date.now() - t0) / 1000, usage: r.usage,
        cases_valid: r.cases.length, cases_rejected: r.rejected.map((x) => x.reason.slice(0, 200)), adjusted: r.adjusted,
        cases_passing_on_correct_app: gate.cases.filter((c) => c.passed).length,
        rules_without_check: gate.rules_without_check,
        cases: r.cases.map((c) => { const g = gate.cases.find((x) => x.id === c.id); return { ...c, passed_on_correct_app: g?.passed, first_error: g?.errors[0] ?? null }; }),
      });
    } catch (e) {
      // Provider errors can name the account; keep only the reason.
      results.push({ model, run, seconds: (Date.now() - t0) / 1000, error: (e as Error).message.replace(/ in organization `[^`]*`/, "").slice(0, 300) });
    }
    console.log(JSON.stringify(results.at(-1)).slice(0, 300));
  }
}
const outDir = join(R, "records", "examiner-trial");
mkdirSync(outDir, { recursive: true });
const file = join(outDir, `${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
writeFileSync(file, JSON.stringify({ at: new Date().toISOString(), mold, results }, null, 2) + "\n");
console.log("written", file);
deployer.stopAll(); world.close();
