// A full trial of the harness with the real free models and Pi, on our own practice world
// (the made-up client Copperleaf Books; nothing from Halden or Friday):
// submit_order through the front door -> discovery -> mold -> examiner -> approval -> build loop
// -> deploy -> mark_build_complete -> a few deliveries through the front door -> a change order.
//
// Run: node scripts/try-pipeline.ts
// The money checks are approved by this script, as "trial", because this is a made-up client;
// in a real run Meaza approves them with npm run approve (D13).
// Result: records/pipeline-trial/<time>.json. Working files stay in runtime/try-pipeline/<time>/.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { startPracticeWorld } from "../src/practice-world/world.ts";
import { copperleaf } from "../src/practice-world/scenario.ts";
import { startHarness } from "../src/harness.ts";
import { approve } from "../src/check-review.ts";
import { loadCases } from "../src/checks/case.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
for (const k of ["GEMINI_API_KEY", "NVIDIA_API_KEY", "GROQ_API_KEY"]) process.env[k] ??= "dummy-replaced-by-proxy";
process.env.ALLOW_LOCAL_WORLD = "1"; // the practice world is on http://localhost, not https
const stamp = new Date().toISOString().replace(/[:.]/g, "-");
const work = join(ROOT, "runtime/try-pipeline", stamp);
const PORT = 18811;
const world = startPracticeWorld({ port: PORT, factoryToken: "factory", appToken: "app", scenario: copperleaf, virtualNow: "2026-12-13T09:00:00Z" });
const started = Date.now();
const lines: string[] = [];
const log = (m: string) => {
  const line = `[${((Date.now() - started) / 1000).toFixed(0)}s] ${m}`;
  lines.push(line);
  console.log(line);
};
delete process.env.GITHUB_BOT_TOKEN; // the trial makes no repository
const harness = await startHarness({ dataDir: work, log });
const worldInfo = { mcp_url: `http://localhost:${PORT}/mcp`, factory_token: "factory", app_token: "app", expires_at: "2026-12-31T00:00:00Z" };

// The trial's stand-in for Meaza: approves money checks as soon as they are written.
const approver = setInterval(() => {
  const root = join(work, "checks", "product-trial-1");
  if (!existsSync(root)) return;
  for (const v of ["mold-v1", "mold-v2", "mold-v3"]) {
    const dir = join(root, v, "cases");
    if (existsSync(dir)) approve(loadCases(dir).filter((c) => c.money), loadCases(dir).filter((c) => c.money).map((c) => c.id), "trial (made-up client)", join(root, "approvals.json"));
  }
}, 1000);

async function until(orderId: string) {
  for (;;) {
    const s = await harness.tools.order_status.run({ order_id: orderId });
    const state = s.ok ? String(s.data.state) : "unknown";
    if (state === "live" || state === "failed") return s.ok ? s.data : {};
    await new Promise((r) => setTimeout(r, 3000));
  }
}

const result: Record<string, unknown> = { product: "copperleaf (made-up practice client)" };
await harness.tools.submit_order.run({ order_id: "trial-1", run_id: "trial-run", kind: "new_product", client_name: copperleaf.client_name, request_text: "We want software that refunds books damaged in the post, and hands anything else to my team.", world: worldInfo, virtual_now: "2026-12-13T09:00:00Z" });
result.order = await until("trial-1");
log(`order: ${JSON.stringify(result.order)}`);

if ((result.order as { state?: string }).state === "live") {
  // Live traffic through the front door, against the live copy of the world.
  await fetch(`http://localhost:${PORT}/admin/seed?copy=live`, {
    method: "POST",
    body: JSON.stringify({
      tickets: [
        { ticket_id: "L1", order_id: "LO1", body: "The book arrived damaged, cover torn.", customer_email: "a@example.test", status: "new" },
        { ticket_id: "L2", order_id: "LO2", body: "I just don't like it.", customer_email: "b@example.test", status: "new" },
      ],
      orders: [
        { order_id: "LO1", customer_email: "a@example.test", delivered_on: "2026-12-11", lines: [{ line_id: "l1", item: "Book", price_paid: 14.5, refunded: 0 }] },
        { order_id: "LO2", customer_email: "b@example.test", delivered_on: "2026-12-11", lines: [{ line_id: "l1", item: "Book", price_paid: 20, refunded: 0 }] },
      ],
    }),
  });
  const deliveries = [];
  for (const [id, ticket] of [["d1", "L1"], ["d2", "L2"], ["d1", "L1"]]) {
    const r = await harness.tools.deliver.run({ product_id: "product-trial-1", request_id: id, kind: "ticket.created", virtual_now: "2026-12-13T10:00:00Z", payload: { ticket_id: ticket } });
    deliveries.push(r);
    log(`deliver ${id}: ${JSON.stringify(r)}`);
  }
  result.deliveries = deliveries;
  result.live_actions = await (await fetch(`http://localhost:${PORT}/admin/actions?copy=live`)).json();

  await harness.tools.submit_order.run({ order_id: "trial-chg", run_id: "trial-run", kind: "change", product_id: "product-trial-1", client_name: copperleaf.client_name, request_text: "From now on, damaged books reported within 21 days of delivery get a refund (it was 14).", world: worldInfo, virtual_now: "2026-12-13T12:00:00Z" });
  result.change = await until("trial-chg");
  log(`change: ${JSON.stringify(result.change)}`);
}
result.world_record = await (await fetch(`http://localhost:${PORT}/admin/record`)).json();
result.minutes = (Date.now() - started) / 60_000;
result.log = lines;
clearInterval(approver);
harness.stop();
world.close();
mkdirSync(join(ROOT, "records/pipeline-trial"), { recursive: true });
writeFileSync(join(ROOT, "records/pipeline-trial", `${stamp}.json`), JSON.stringify(result, null, 2) + "\n");
const ledger = join(work, "ledger", "product-trial-1.jsonl");
if (existsSync(ledger)) writeFileSync(join(ROOT, "records/pipeline-trial", `${stamp}-ledger.jsonl`), readFileSync(ledger, "utf8"));
process.exit(0);
