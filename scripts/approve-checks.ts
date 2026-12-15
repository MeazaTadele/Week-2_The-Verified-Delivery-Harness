// Meaza's approval of the money checks (decision D13).
//
// Run: npm run approve -- <product_id>
// It shows the money checks of the product's newest mold that still wait, one by one, and asks
// "approve? (y/n)". An approval is tied to the check's exact text (its fingerprint), so a check
// that changes later must be approved again. The harness waits for this before the gate releases.

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { approve, caseHash, pendingApprovals, moneyReviewSheet } from "../src/check-review.ts";
import { loadCases } from "../src/checks/case.ts";

const productId = process.argv[2];
const dataDir = process.env.DATA_DIR ?? "runtime";
if (!productId) {
  console.error("usage: npm run approve -- <product_id>");
  process.exit(1);
}
const root = join(dataDir, "checks", productId);
if (!existsSync(root)) {
  console.error(`no checks for ${productId} in ${root}`);
  process.exit(1);
}
// The newest mold version's checks: mold-v1, mold-v2, ...
const newest = readdirSync(root).filter((d) => /^mold-v\d+$/.test(d)).sort((a, b) => Number(a.slice(6)) - Number(b.slice(6))).at(-1);
if (!newest) {
  console.error(`no mold-v* folder in ${root}`);
  process.exit(1);
}
const dir = join(root, newest);
const split = JSON.parse(readFileSync(join(dir, "split.json"), "utf8")) as { hidden: string[] };
const cases = loadCases(join(dir, "cases")).filter((c) => split.hidden.includes(c.id));
const file = join(root, "approvals.json");
const waiting = pendingApprovals(cases, file);
if (!waiting.length) {
  console.log("Every money check is approved. Nothing to do.");
  process.exit(0);
}

const rl = createInterface({ input: process.stdin, output: process.stdout });
const who = (await rl.question("Your name (written into the approval record): ")).trim() || "Meaza";
const approved: string[] = [];
for (const id of waiting) {
  const c = cases.find((x) => x.id === id)!;
  console.log("\n" + moneyReviewSheet([c]));
  console.log("Situation the check sets up (what the world's reading tools answer):");
  console.log(JSON.stringify(c.fixtures, null, 2).slice(0, 3000));
  const answer = (await rl.question(`Approve ${id} (fingerprint ${caseHash(c)})? y/n: `)).trim().toLowerCase();
  if (answer === "y" || answer === "yes") approved.push(id);
  else console.log(`${id} not approved. The gate will not release until it is approved, or the check is rewritten.`);
}
rl.close();
approve(cases, approved, who, file);
console.log(`\nApproved ${approved.length} of ${waiting.length}. Recorded in ${file}.`);
