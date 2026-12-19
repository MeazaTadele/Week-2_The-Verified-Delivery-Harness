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
//   checks/<run>/<product>/        the checks of every run (not limited by --run), as the harness kept them: each mold
//                                  version's MOLD.md, cases/ (hidden and visible), split.json,
//                                  MONEY_CHECKS.md, examiner-output.json (kept and rejected, with
//                                  reasons), agreement.json, and approvals.json (Meaza's answers)
//   gate/<run>/<product>/          every gate record of that run (one per build tried)
//   molds/<run>/<product>-mold-v<N>.md   each mold, copied out of checks/ so it is easy to find
//   CHECKS.md                      for every run and mold: which checks cover each rule, hidden or
//                                  visible, money or not, Meaza's answer, and the last gate result
//
// Every figure is computed here from those files. Nothing is typed by hand (CLAUDE.md rule 1).
//
// Run:  npm run export-records -- [--data runtime] [--out .] [--run <run_id> ...]
// With --run, deliveries/ and the delivery figures keep only those Sim Hours runs (the brief asks
// for the runs you submitted). Without it, every run in the data folder is kept.

import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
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
    ledger.some((e) => e.model.startsWith("openrouter/"))
      ? "Cost: the free-tier models record no price, so their cost shows as \"not priced\". The paid builder (DeepSeek through OpenRouter, P125) is not priced in the ledger either: its lines say to see the key's usage on OpenRouter (gap G118). Tokens are what each provider reported, cached input included in the input column only where the provider reported it separately."
      : "Cost: every model used is on a free tier, so no price is recorded and cost shows as \"not priced\". Tokens are what each provider reported.", "",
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
  written.push(...exportChecks(data, out, ledger, keepRun));
  return written;
}

// 5. checks/, gate/, molds/ and CHECKS.md (the rubric reads the checks "where DESIGN.md states",
// the gate's records and which rules each check covers; P134). A product's checks of an earlier
// run were moved to archive/<product>/<time>/ when a new run began (G75), so both places are read.
// Which run a folder belongs to: the examiner's ledger line closest in time to the examiner's own
// output (examiner-output.json "at"), else the product's saved state for the current folder.
type Group = { product: string; checks: string; gate: string; run: string };
const dirs = (dir: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory()).sort() : []);

export function runOfChecks(checksRoot: string, product: string, ledger: LedgerEntry[]): string | null {
  const outputs = dirs(checksRoot).filter((d) => d.startsWith("mold-v"))
    .map((d) => json<{ at?: string }>(join(checksRoot, d, "examiner-output.json"), {}).at).filter((a): a is string => !!a);
  let best: { run: string; gap: number } | null = null;
  for (const at of outputs) {
    for (const e of ledger) {
      if (e.product_id !== product || e.stage !== "examiner" || !e.run_id) continue;
      const gap = Math.abs(ms(e.ended_at, at));
      if (gap <= 15 * 60_000 && (!best || gap < best.gap)) best = { run: e.run_id, gap };
    }
  }
  return best?.run ?? null;
}

function exportChecks(data: string, out: string, ledger: LedgerEntry[], keepRun: (run: string | null) => boolean): string[] {
  const written: string[] = [];
  const groups: Group[] = [];
  for (const product of dirs(join(data, "checks"))) {
    const checks = join(data, "checks", product);
    const saved = json<{ run_id?: string }>(join(data, "products", product, "state.json"), {}).run_id ?? null;
    groups.push({ product, checks, gate: join(data, "gate", product), run: runOfChecks(checks, product, ledger) ?? saved ?? "run-unknown" });
  }
  for (const product of dirs(join(data, "archive"))) {
    for (const stamp of dirs(join(data, "archive", product))) {
      const checks = join(data, "archive", product, stamp, "checks");
      if (!existsSync(checks)) continue;
      groups.push({ product, checks, gate: join(data, "archive", product, stamp, "gate-records"), run: runOfChecks(checks, product, ledger) ?? `run-unknown-${stamp}` });
    }
  }
  // Every run's checks, molds and gate records are kept, even with --run: CLAIMS.md cites the
  // practice runs' checks for its gaps. --run still limits deliveries/ and the delivery figures.
  void keepRun;
  const kept = groups;
  const used = new Set<string>();
  const sections: string[] = [];
  for (const g of kept.sort((a, b) => `${a.run}/${a.product}`.localeCompare(`${b.run}/${b.product}`))) {
    let name = `${g.run}/${g.product}`;
    for (let n = 2; used.has(name); n++) name = `${g.run}/${g.product}-${n}`;
    used.add(name);
    cpSync(g.checks, join(out, "checks", name), { recursive: true });
    written.push(join(out, "checks", name));
    if (existsSync(g.gate)) { cpSync(g.gate, join(out, "gate", name), { recursive: true }); written.push(join(out, "gate", name)); }
    for (const v of dirs(g.checks).filter((d) => d.startsWith("mold-v"))) {
      if (!existsSync(join(g.checks, v, "MOLD.md"))) continue;
      const mold = join(out, "molds", `${name}-${v.replace("mold-", "mold-")}.md`);
      mkdirSync(join(mold, ".."), { recursive: true });
      copyFileSync(join(g.checks, v, "MOLD.md"), mold);
      written.push(mold);
    }
    sections.push(checksSection(name, g));
  }
  const md = [
    "# Checks", "",
    "Made by `scripts/export-records.ts` from the checks and gate records the harness kept (now copied to `checks/` and `gate/`). Nothing here is typed by hand.", "",
    "For each run, product and mold version: every rule, the checks that cite it (**H** hidden: only the gate runs it; **V** visible: the builder sees it), whether it moves money (**$**), Meaza's answer to a money check, and the result in the last gate record. A rule with no check is not tested before release.", "",
    sections.length ? sections.join("\n") : "No checks kept.", "",
  ].join("\n");
  writeFileSync(join(out, "CHECKS.md"), md);
  written.push(join(out, "CHECKS.md"));
  return written;
}

type CaseFile = { id: string; rules: string[]; money: boolean; title?: string };
type GateFile = { version: string; started_at: string; verdict: string; reason: string; cases: { id: string; passed: boolean }[] };
type Answer = { decision?: string; approved_by?: string; reason?: string };

function checksSection(name: string, g: Group): string {
  const approvals = json<Record<string, Answer>>(join(g.checks, "approvals.json"), {});
  const gates = files(g.gate, ".json").filter((f) => !f.startsWith("mutation-")).map((f) => json<GateFile>(join(g.gate, f), {} as GateFile))
    .filter((r) => r.started_at).sort((a, b) => a.started_at.localeCompare(b.started_at));
  const last = gates.at(-1);
  const parts: string[] = [`## ${name}`, ""];
  parts.push(gates.length
    ? `Gate records: ${gates.length}. ` + gates.map((r) => `${r.version}: ${r.cases.filter((c) => c.passed).length}/${r.cases.length} ${r.verdict}`).join("; ") + "."
    : "Gate records: none (no build reached the gate).", "");
  for (const v of dirs(g.checks).filter((d) => d.startsWith("mold-v"))) {
    const dir = join(g.checks, v);
    const cases = files(join(dir, "cases"), ".json").map((f) => json<CaseFile>(join(dir, "cases", f), {} as CaseFile)).filter((c) => c.id);
    const split = json<{ visible?: string[]; hidden?: string[] }>(join(dir, "split.json"), {});
    const exam = json<{ accepted?: string[]; rejected?: unknown[] }>(join(dir, "examiner-output.json"), {});
    const moldText = existsSync(join(dir, "MOLD.md")) ? readFileSync(join(dir, "MOLD.md"), "utf8") : "";
    const rules = [...moldText.split("## How success")[0].matchAll(/^- \*\*([A-Z]+\d+)\*\* (.*)$/gm)].map((m) => ({ id: m[1], text: m[2].replace(/ _\(source:.*$/, "") }));
    const label = (c: CaseFile) => {
      const side = split.visible?.includes(c.id) ? "V" : "H";
      const answer = approvals[c.id]?.decision === "set_aside" ? ", set aside by a person" : approvals[c.id]?.decision === "approved" ? ", approved" : "";
      const result = last ? last.cases.find((x) => x.id === c.id) : undefined;
      return `\`${c.id}\` (${side}${c.money ? ", $" : ""}${answer}${result ? `, last gate ${result.passed ? "passed" : "failed"}` : ""})`;
    };
    const rows = rules.map((r) => {
      const covering = cases.filter((c) => c.rules.includes(r.id));
      return [r.id, r.text.replace(/\|/g, "/").slice(0, 120), covering.length ? covering.map(label).join("<br>") : "**none**"];
    });
    const uncovered = rows.filter((r) => r[2] === "**none**").length;
    parts.push(`### ${v}`, "",
      `Checks: ${cases.length} (hidden ${cases.filter((c) => !split.visible?.includes(c.id)).length}, visible ${cases.filter((c) => split.visible?.includes(c.id)).length}). ` +
      `The examiner's output kept ${exam.accepted?.length ?? 0} and rejected ${exam.rejected?.length ?? 0} (reasons in \`checks/${name}/${v}/examiner-output.json\`). ` +
      `Rules and decisions with no check: ${uncovered} of ${rules.length}.`, "",
      rows.length ? table(["Rule", "Text", "Checks"], rows) : (moldText ? "No rules found in MOLD.md." : "This folder has no MOLD.md (an older run): the checks are listed by file in `cases/`."), "");
  }
  return parts.join("\n");
}

if (isMain(import.meta.url)) {
  const args = parseArgs(process.argv.slice(2));
  const written = exportRecords(args);
  console.log(`wrote ${written.length} files:\n${written.map((f) => `- ${f}`).join("\n")}`);
}
