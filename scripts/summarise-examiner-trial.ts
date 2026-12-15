// Prints a table computed from an examiner-trial record (scripts/examiner-trial.ts writes them).
// Run: node scripts/summarise-examiner-trial.ts records/examiner-trial/<file>.json
import { readFileSync } from "node:fs";

type Case = { id: string; passed_on_correct_app?: boolean; first_error: string | null };
type Result = { model: string; run: number; seconds: number; error?: string; cases?: Case[]; rules_without_check?: string[]; usage?: { output_tokens: number } };
const record = JSON.parse(readFileSync(process.argv[2], "utf8")) as { results: Result[] };

console.log("| model | run | seconds | output tokens | checks written | pass on correct app | rules with no check |");
console.log("|---|---|---|---|---|---|---|");
for (const r of record.results) {
  if (r.error) { console.log(`| ${r.model} | ${r.run} | ${r.seconds.toFixed(1)} | - | error: ${r.error.slice(0, 60)} | - | - |`); continue; }
  const cases = r.cases ?? [];
  const passed = cases.filter((c) => c.passed_on_correct_app).length;
  console.log(`| ${r.model} | ${r.run} | ${r.seconds.toFixed(1)} | ${r.usage?.output_tokens} | ${cases.length} | ${passed} | ${(r.rules_without_check ?? []).join(", ") || "none"} |`);
}

// Why checks failed against an app that is correct: group the first error of each failing check.
const reasons = new Map<string, number>();
for (const r of record.results) for (const c of r.cases ?? []) {
  if (c.passed_on_correct_app || !c.first_error) continue;
  const e = c.first_error;
  const kind = /"contains"/.test(e) ? "expects wording the rules do not set"
    : /expected status/.test(e) ? "expects a different delivery status"
    : /expected \w+_get /.test(e) ? "expects a read call (only changes are recorded)"
    : /channel/.test(e) ? "expects a value the rules do not set (e.g. channel)"
    : "other";
  reasons.set(kind, (reasons.get(kind) ?? 0) + 1);
}
console.log("\n| why a check failed on the correct app | checks |");
console.log("|---|---|");
for (const [k, n] of reasons) console.log(`| ${k} | ${n} |`);
