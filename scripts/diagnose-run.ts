// Read-only: collects what one product's build and gate runs left in runtime/ into one report,
// so a failed run can be studied without opening a dozen files by hand.
//
// It reads, and never changes:
//   runtime/gate/<product>/*.json                       each gate run: every check, every attempt, every error
//   runtime/products/<product>/code/data/<version>/     what the tested app did: calls.jsonl, results.jsonl
//   runtime/logs/<product>-test-<version>.log           the tested app's own output (crashes, stack traces)
//   runtime/checks/<product>/mold-v*/                   the checks (cases/), the split, approvals.json
//   runtime/products/<product>/code/product.ts          the app's logic as it was kept at the end
//
// It writes one file: runtime/diagnosis-<product>.md (runtime/ is never committed: .gitignore).
// Anything that looks like a key is replaced with [redacted] before writing.
//
// Run:  node scripts/diagnose-run.ts [--data runtime] [--product product-check-order-1]
// Without --product, the product with the newest gate record is used.

import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { isMain } from "../src/is-main.ts";

const KEY_LIKE = /(AIza[0-9A-Za-z_-]{10,}|AQ\.Ab8[0-9A-Za-z_-]{10,}|nvapi-[0-9A-Za-z_-]{10,}|gsk_[0-9A-Za-z]{10,}|sk-or-[0-9A-Za-z-]{10,}|ghp_[0-9A-Za-z]{10,}|github_pat_[0-9A-Za-z_]{10,}|whsec_[0-9A-Za-z+/=]{8,}|eyJ[0-9A-Za-z_-]{20,}\.[0-9A-Za-z_.-]+)/g;
export const redact = (text: string) => text.replace(KEY_LIKE, "[redacted]");

const read = (path: string) => (existsSync(path) ? readFileSync(path, "utf8") : "");
const jsonl = (path: string) =>
  read(path).split("\n").filter(Boolean).flatMap((l) => {
    try { return [JSON.parse(l)]; } catch { return []; }
  });
const cut = (s: unknown, n: number) => {
  const t = typeof s === "string" ? s : JSON.stringify(s);
  return t && t.length > n ? `${t.slice(0, n)}…` : t;
};
const files = (dir: string, ext: string) => (existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith(ext)).map((f) => join(dir, f)) : []);

function newestProduct(data: string): string | null {
  const gate = join(data, "gate");
  if (!existsSync(gate)) return null;
  let best: { id: string; t: number } | null = null;
  for (const id of readdirSync(gate)) {
    for (const f of files(join(gate, id), ".json")) {
      const t = statSync(f).mtimeMs;
      if (!best || t > best.t) best = { id, t };
    }
  }
  return best?.id ?? null;
}

export function diagnose(data: string, product: string): string {
  const out: string[] = [`# Diagnosis of ${product}`, "", `Made ${new Date().toISOString()} from ${data}. Read-only; nothing was changed.`, ""];

  // 1. Gate runs, oldest first.
  const gates = files(join(data, "gate", product), ".json")
    .map((f) => ({ f, r: JSON.parse(read(f)) }))
    .sort((a, b) => String(a.r.started_at).localeCompare(String(b.r.started_at)));
  out.push("## 1. Gate runs", "");
  if (!gates.length) out.push("No gate records.", "");
  for (const { r } of gates) {
    out.push(`### ${r.version} (${r.started_at}): ${r.verdict}`, "", `Reason: ${r.reason}`, "");
    out.push("| check | money | attempts (1st, 2nd) |", "|---|---|---|");
    for (const c of r.cases) out.push(`| ${c.id} | ${c.money ? "yes" : "no"} | ${c.attempts.map((a: boolean) => (a ? "pass" : "FAIL")).join(", ") || "did not run"} |`);
    out.push("");
    for (const c of r.cases.filter((x: { errors: string[] }) => x.errors.length)) {
      out.push(`- **${c.id}** errors, in attempt order (only failed attempts have one):`);
      for (const e of c.errors) out.push(`  - ${e}`);
    }
    if (r.rules_without_check?.length) out.push("", `Rules with no check: ${r.rules_without_check.join(", ")}`);
    out.push("");
  }

  // 2. What each tested version did: its answers and its world calls, by request.
  const code = join(data, "products", product, "code");
  const dataRoot = join(code, "data");
  const versions = existsSync(dataRoot) ? readdirSync(dataRoot).sort() : [];
  out.push("## 2. What the app did, per tested version", "");
  for (const v of versions) {
    const calls = jsonl(join(dataRoot, v, "calls.jsonl"));
    const answers = new Map<string, { status?: string; summary?: string }>();
    for (const a of jsonl(join(dataRoot, v, "results.jsonl"))) answers.set(String(a.id), a.result);
    out.push(`### ${v}`, "", `${calls.length} world calls, ${answers.size} answers.`, "");
    const order: string[] = [];
    for (const c of calls) if (!order.includes(c.request_id)) order.push(c.request_id);
    // Requests that got an answer but made no world call are shown too.
    for (const id of answers.keys()) {
      const rid = id.replace(/^request:/, "");
      if (id.startsWith("request:") && !order.includes(rid)) order.push(rid);
    }
    for (const rid of order) {
      // A webhook's answer is saved under its event key; those are listed after the requests.
      const answer = answers.get(`request:${rid}`);
      out.push(`- \`${rid}\` → ${answer ? `**${answer.status}**: ${cut(answer.summary ?? "", 300)}` : "(no saved answer)"}`);
      for (const c of calls.filter((x) => x.request_id === rid)) {
        out.push(`  - ${c.tool} ${cut(c.args, 200)} → ${c.ok ? `ok ${cut(c.result, 200)}` : `ERROR ${cut(c.error, 200)}`}`);
      }
    }
    const events = [...answers.entries()].filter(([k]) => k.startsWith("event:"));
    if (events.length) {
      out.push("", "Webhook answers:");
      for (const [k, a] of events) out.push(`- \`${k}\` → **${a.status}**: ${cut(a.summary ?? "", 300)}`);
    }
    out.push("");
  }

  // 3. The tested app's own output.
  out.push("## 3. App logs (last 60 lines each)", "");
  for (const f of files(join(data, "logs"), ".log").filter((x) => x.includes(`${product}-test-`)).sort()) {
    const lines = read(f).split("\n");
    out.push(`### ${f.split(/[\\/]/).pop()}`, "", "```", ...lines.slice(-60), "```", "");
  }

  // 4. The checks, the split and the approvals.
  const checks = join(data, "checks", product);
  const molds = existsSync(checks) ? readdirSync(checks).filter((d) => d.startsWith("mold-v")).sort() : [];
  const mold = molds.at(-1);
  if (mold) {
    const dir = join(checks, mold);
    out.push(`## 4. Checks (${mold})`, "", "Split: " + read(join(dir, "split.json")).replace(/\s+/g, " "), "");
    const approvals = read(join(checks, "approvals.json"));
    if (approvals) {
      out.push("Approvals:", "");
      for (const [id, d] of Object.entries(JSON.parse(approvals) as Record<string, { decision?: string; at: string; reason?: string }>)) {
        out.push(`- ${id}: ${d.decision ?? "approved"} at ${d.at}${d.reason ? ` (reason: ${d.reason})` : ""}`);
      }
      out.push("");
    }
    for (const f of files(join(dir, "cases"), ".json").sort()) out.push(`### ${f.split(/[\\/]/).pop()}`, "", "```json", JSON.stringify(JSON.parse(read(f))), "```", "");
  }

  // 5. The app's logic as kept, and the last feedback the builder got.
  out.push("## 5. product.ts as kept at the end", "", "```ts", read(join(code, "product.ts")) || "(missing)", "```", "");
  out.push("## 6. FEEDBACK.md given to the last attempt (first 80 lines)", "", "```", ...read(join(code, "FEEDBACK.md")).split("\n").slice(0, 80), "```", "");

  return redact(out.join("\n"));
}

if (isMain(import.meta.url)) {
  const argv = process.argv.slice(2);
  const arg = (name: string) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const data = arg("--data") ?? "runtime";
  const product = arg("--product") ?? newestProduct(data);
  if (!product) {
    console.error(`no gate records under ${join(data, "gate")}`);
    process.exit(1);
  }
  const report = diagnose(data, product);
  const path = join(data, `diagnosis-${product}.md`);
  writeFileSync(path, report);
  console.log(`wrote ${path} (${report.split("\n").length} lines)`);
}
