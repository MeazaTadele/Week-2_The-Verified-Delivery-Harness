// Prints one row per model from every file in records/builder-trial/: how many calls were made,
// how many came back with code, how many passed all 12 cases, and the seconds each graded call took.
// Run: node scripts/summarise-builder-trial.ts
import { readdirSync, readFileSync } from "node:fs";

const dir = new URL("../records/builder-trial/", import.meta.url);
type R = { provider: string; model: string; outcome: string; cases_passed?: number; cases_total?: number; seconds?: number; http_status?: number; used_tool?: boolean };
const rows = new Map<string, R[]>();
for (const f of readdirSync(dir).filter((f) => f.endsWith(".json")).sort()) {
  for (const r of JSON.parse(readFileSync(new URL(f, dir), "utf8")).results as R[]) {
    // Calls refused because of the trial's own key handling (Gemini 400 "Authorization header") are not the model's result.
    if (r.provider === "gemini" && r.http_status === 400) continue;
    const key = `${r.provider} ${r.model}`;
    rows.set(key, [...(rows.get(key) ?? []), r]);
  }
}
console.log("| Provider | Model | Calls | Came back with code | All 12 cases right | Cases right per graded call | Seconds per graded call | Other outcomes |");
console.log("|---|---|---|---|---|---|---|---|");
for (const [key, rs] of rows) {
  const [provider, model] = key.split(" ");
  const graded = rs.filter((r) => r.outcome === "graded");
  const perfect = graded.filter((r) => r.cases_passed === r.cases_total).length;
  const other = rs.filter((r) => r.outcome !== "graded").map((r) => (r.http_status ? `${r.outcome} ${r.http_status}` : r.outcome));
  console.log(`| ${provider} | ${model} | ${rs.length} | ${graded.length} | ${perfect} | ${graded.map((r) => r.cases_passed).join(", ") || "-"} | ${graded.map((r) => r.seconds).join(", ") || "-"} | ${other.join("; ") || "-"} |`);
}
