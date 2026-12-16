// The Final 3 export (G52): turns what the harness saved under runtime/ into the files the brief
// asks for in the harness repository:
//
//   ledger/<product>.jsonl         every stage run of every product (copied as saved)
//   conversations/<product>.jsonl  the question-and-answer logs behind each mold (copied as saved)
//   deliveries/<run>.jsonl         each delivery the harness answered in that run: request id,
//                                  version that served it, status, times
//   RELEASES.md                    each release: product, version, commit, time, run
//   RESULTS.md                     time and tokens per stage, per accepted change and per
//                                  delivery, and each routing change with its reason and effect
//
// Every figure is computed here from those files. Nothing is typed by hand (CLAUDE.md rule 1).
//
// Run:  npm run export-records -- [--data runtime] [--out .] [--run <run_id> ...]
// With --run, deliveries/ and the delivery figures keep only those Sim Hours runs (the brief asks
// for the runs you submitted). Without it, every run in the data folder is kept.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMain } from "../src/is-main.ts";
import type { LedgerEntry } from "../src/ledger.ts";

type Delivery = {
  request_id: string; final: boolean; product_id: string; run_id: string | null; kind: string;
  virtual_now: string; received_at: string; answered_at: string;
  result: { status?: string; served_by_version?: string | null; summary?: string };
};
type Release = { product_id: string; version: string; commit: string | null; repo_url: string | null; order_id: string; run_id: string; at: string };
type Move = { at: string; list: string; from: string; to: string | null; reason: string };
type Order = { order_id: string; run_id: string; kind: string; product_id: string; received_at: string; state: string; release?: { version: string } };

export function parseArgs(argv: string[]): { data: string; out: string; runs: string[] } {
  const args = { data: "runtime", out: ".", runs: [] as string[] };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--data") args.data = argv[++i];
    else if (argv[i] === "--out") args.out = argv[++i];
    else if (argv[i] === "--run") args.runs.push(argv[++i]);
  }
  return args;
}

const jsonl = <T>(file: string): T[] =>
  existsSync(file) ? readFileSync(file, "utf8").split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as T) : [];
const json = <T>(file: string, empty: T): T => (existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as T) : empty);
const files = (dir: string, ext: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).sort() : []);

const ms = (a: string, b: string) => new Date(b).getTime() - new Date(a).getTime();
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const round = (x: number, digits = 1) => Number(x.toFixed(digits));
// The value at a fraction of the sorted list (0.5 = median), nearest rank.
export function percentile(xs: number[], p: number): number {
  if (!xs.length) return NaN;
  const sorted = [...xs].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
}
const cell = (x: number) => (Number.isNaN(x) ? "–" : String(x));
const table = (head: string[], rows: (string | number)[][]) =>
  [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");
const tokens = (es: LedgerEntry[]) => ({ input: sum(es.map((e) => e.usage.input_tokens)), output: sum(es.map((e) => e.usage.output_tokens)) });
// A line counts as priced only when the ledger worked its cost out from a list price (costOf in
// src/ledger.ts). Free-tier model lines carry no price, so their cost is shown as not priced.
const cost = (es: LedgerEntry[]) => {
  const withModel = es.filter((e) => e.model !== "none");
  if (!withModel.length) return "no model used";
  if (withModel.some((e) => e.cost_usd === null || !/^list price/.test(e.cost_note))) return "not priced (free tier)";
  return `$${sum(withModel.map((e) => e.cost_usd ?? 0)).toFixed(4)}`;
};

export function exportRecords(options: { data: string; out: string; runs: string[]; now?: Date }): string[] {
  const { data, out } = options;
  const written: string[] = [];
  const keepRun = (run: string | null) => !options.runs.length || (run !== null && options.runs.includes(run));

  // 1. ledger/ and conversations/: copied as the harness saved them.
  const ledger: LedgerEntry[] = [];
  for (const dir of ["ledger", "conversations"]) {
    for (const f of files(join(data, dir), ".jsonl")) {
      mkdirSync(join(out, dir), { recursive: true });
      copyFileSync(join(data, dir, f), join(out, dir, f));
      written.push(join(out, dir, f));
      if (dir === "ledger") ledger.push(...jsonl<LedgerEntry>(join(data, dir, f)));
    }
  }

  // 2. deliveries/: the final answer to each request id, one file per run.
  const finals = new Map<string, Delivery>();
  for (const d of jsonl<Delivery>(join(data, "deliveries.log.jsonl"))) if (d.final && keepRun(d.run_id)) finals.set(d.request_id, d);
  const deliveries = [...finals.values()];
  const byRun = new Map<string, Delivery[]>();
  for (const d of deliveries) byRun.set(d.run_id ?? "no-run", [...(byRun.get(d.run_id ?? "no-run") ?? []), d]);
  for (const [run, ds] of byRun) {
    mkdirSync(join(out, "deliveries"), { recursive: true });
    const file = join(out, "deliveries", `${run}.jsonl`);
    writeFileSync(file, ds.map((d) => JSON.stringify({
      request_id: d.request_id, product_id: d.product_id, kind: d.kind, served_by_version: d.result.served_by_version ?? null,
      status: d.result.status ?? null, virtual_now: d.virtual_now, received_at: d.received_at, answered_at: d.answered_at,
    })).join("\n") + "\n");
    written.push(file);
  }

  // 3. RELEASES.md
  const releases = files(join(data, "records"), ".json").filter((f) => f.startsWith("release-"))
    .map((f) => json<Release>(join(data, "records", f), {} as Release)).sort((a, b) => a.at.localeCompare(b.at));
  const releasesMd = [
    "# Releases", "",
    "Made by `scripts/export-records.ts` from the release records (`records/release-*.json`) in the harness's data folder. Nothing here is typed by hand.", "",
    releases.length
      ? table(["Product", "Version", "Commit", "Released at (UTC)", "Sim Hours run", "Order", "Repository"],
        releases.map((r) => [r.product_id, r.version, r.commit ? `\`${r.commit}\`` : "none", r.at, r.run_id, r.order_id, r.repo_url ?? "local only"]))
      : "No release yet.", "",
  ].join("\n");
  writeFileSync(join(out, "RELEASES.md"), releasesMd);
  written.push(join(out, "RELEASES.md"));

  // 4. RESULTS.md
  const stages = [...new Set(ledger.map((e) => e.stage))];
  const stageRows = stages.map((s) => {
    const es = ledger.filter((e) => e.stage === s);
    const t = tokens(es);
    return [s, es.length, es.filter((e) => e.outcome === "passed").length, round(sum(es.map((e) => e.seconds))), round(sum(es.map((e) => e.seconds)) / es.length), t.input, t.output, cost(es)];
  });

  // An accepted change = an order that ended in a release. Its time runs from the order arriving to
  // its release record; its tokens are every ledger line of that order.
  const orders = json<Order[]>(join(data, "orders.json"), []);
  const changeRows = orders.filter((o) => o.release).map((o) => {
    const es = ledger.filter((e) => e.order_id === o.order_id);
    const rel = releases.find((r) => r.order_id === o.order_id && r.version === o.release!.version);
    const t = tokens(es);
    return [o.order_id, o.kind, o.release!.version, o.run_id, rel ? round(ms(o.received_at, rel.at) / 60_000) : "–",
      es.filter((e) => e.stage === "implement").length, round(sum(es.map((e) => e.seconds)) / 60), t.input, t.output, cost(es)];
  });
  const notAccepted = orders.filter((o) => !o.release).map((o) => `- ${o.order_id} (${o.kind}): ended "${o.state}"`);

  const latencies = (ds: Delivery[]) => ds.map((d) => ms(d.received_at, d.answered_at) / 1000);
  const deliveryRows = [...byRun].map(([run, ds]) => {
    const l = latencies(ds);
    const statuses = ["handled", "deferred", "rejected"].map((s) => ds.filter((d) => d.result.status === s).length);
    const versions = [...new Set(ds.map((d) => d.result.served_by_version ?? "none"))].join(", ");
    return [run, ds.length, ...statuses, versions, cell(round(percentile(l, 0.5), 2)), cell(round(percentile(l, 0.95), 2)), cell(round(Math.max(...l), 2))];
  });
  const judgeEntries = jsonl<{ at: string }>(join(data, "judgements.jsonl"));

  // Routing changes and their effect: the stage the move happened in, and how that stage ended.
  const moves = jsonl<Move>(join(data, "routing.jsonl"));
  const STAGE_OF: Record<string, string[]> = { builder: ["implement"], discovery: ["discovery", "change-mold"], examiner: ["examiner", "agreement"], judge: [] };
  const moveRows = moves.map((m) => {
    const t = new Date(m.at).getTime();
    const entry = ledger.find((e) => (STAGE_OF[m.list] ?? []).includes(e.stage) && new Date(e.started_at).getTime() <= t && t <= new Date(e.ended_at).getTime());
    const effect = m.list === "judge"
      ? "a delivery's judgement (see deliveries/)"
      : entry ? `${entry.stage} ${entry.outcome} in ${round(entry.seconds)} s${entry.model !== "none" ? ` (ran on ${entry.model})` : ""}` : "no matching ledger line";
    return [m.at, m.list, m.from, m.to ?? "none left", m.reason.replace(/\|/g, "/").replace(/\s+/g, " ").slice(0, 140), effect];
  });

  const resultsMd = [
    "# Results", "",
    `Made by \`scripts/export-records.ts\` on ${(options.now ?? new Date()).toISOString()} from \`ledger/\`, \`deliveries.log.jsonl\`, \`orders.json\`, \`records/\` and \`routing.jsonl\` in the harness's data folder${options.runs.length ? `, keeping only the runs ${options.runs.join(", ")}` : ""}. Nothing here is typed by hand.`, "",
    "Cost: every model used is on a free tier, so no price is recorded and cost shows as \"not priced\". Tokens are what each provider reported.", "",
    "## Per stage", "",
    stageRows.length ? table(["Stage", "Runs", "Passed", "Total seconds", "Seconds per run", "Input tokens", "Output tokens", "Cost"], stageRows) : "No ledger lines.", "",
    "## Per accepted change", "",
    "An accepted change is an order that ended in a release. Minutes to live: from the order arriving to its release. Ledger minutes: the sum of its stage times (the wait for a person's approval is in the first, not the second).", "",
    changeRows.length ? table(["Order", "Kind", "Version", "Run", "Minutes to live", "Build attempts", "Ledger minutes", "Input tokens", "Output tokens", "Cost"], changeRows) : "No accepted change.", "",
    ...(notAccepted.length ? ["Orders that did not end in a release:", "", ...notAccepted, ""] : []),
    "## Per delivery", "",
    "Seconds from receiving a delivery to answering it. Model calls the app made through the judge are not in the ledger; their count is below.", "",
    deliveryRows.length ? table(["Run", "Deliveries", "Handled", "Deferred", "Rejected", "Served by", "Median s", "95th pct s", "Max s"], deliveryRows) : "No delivery answered.", "",
    `Judge calls recorded: ${judgeEntries.length}.`, "",
    "## Routing changes", "",
    "Each time a model failed and the harness moved to the next model in its list, with the provider's reason and how the stage then ended.", "",
    moveRows.length ? table(["At (UTC)", "List", "From", "To", "Reason", "Effect"], moveRows) : "No routing change recorded.", "",
  ].join("\n");
  writeFileSync(join(out, "RESULTS.md"), resultsMd);
  written.push(join(out, "RESULTS.md"));
  return written;
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const written = exportRecords(args);
  console.log(`wrote ${written.length} files:\n${written.map((f) => `- ${f}`).join("\n")}`);
}
