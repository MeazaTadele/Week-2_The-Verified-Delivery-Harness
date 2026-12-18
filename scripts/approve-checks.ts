// Meaza's approval of the money checks (decision D13).
//
// Run: npm run approve -- <product_id>
// First it answers any open "stuck check" question (G55, P60): a check that was the only failure
// on two builds in a row. k keeps it (it goes on blocking), s sets it aside (a reason is asked).
// Then it shows the money checks of the product's newest mold that still wait, one by one, and asks
// "approve? (y/n)". y approves; n sets the check aside, with a reason (P59): a set-aside check
// no longer gates. Either decision is tied to the check's exact text (its fingerprint), so a check
// that changes later must be decided again. The harness waits for this before building.

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { answerStuck, approve, caseHash, pendingApprovals, moneyReviewSheet, readStuck, setAside } from "../src/check-review.ts";
import { loadCases } from "../src/checks/case.ts";
import { answerRelease, readRelease, releaseSheet } from "../src/release-question.ts";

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
// The mold version the pipeline wrote last (G75: by time, not by number, so a folder left over
// from an earlier run with a higher number is never read instead).
const newest = readdirSync(root).filter((d) => /^mold-v\d+$/.test(d)).sort((a, b) => statSync(join(root, a)).mtimeMs - statSync(join(root, b)).mtimeMs).at(-1);
if (!newest) {
  console.error(`no mold-v* folder in ${root}`);
  process.exit(1);
}
const dir = join(root, newest);
const split = JSON.parse(readFileSync(join(dir, "split.json"), "utf8")) as { hidden: string[] };
const cases = loadCases(join(dir, "cases")).filter((c) => split.hidden.includes(c.id));
const file = join(root, "approvals.json");
const stuckFile = join(root, "stuck.json");
const openStuck = readStuck(stuckFile).filter((e) => !e.decision);
const warningsFile = join(dir, "field-warnings.json");
const warnings = existsSync(warningsFile) ? (JSON.parse(readFileSync(warningsFile, "utf8")) as Record<string, string[]>) : {};
const waiting = pendingApprovals(cases, file);
const releaseFile = join(root, "release.json");
const openRelease = readRelease(releaseFile).filter((e) => !e.decision);
if (!waiting.length && !openStuck.length && !openRelease.length) {
  console.log("Every money check is decided and no check is waiting for you. Nothing to do.");
  process.exit(0);
}
console.log(`The rules the checks test are in ${join(dir, "MOLD.md")}.`);

const rl = createInterface({ input: process.stdin, output: process.stdout });
const who = (await rl.question("Your name (written into the approval record): ")).trim() || "Meaza";
const reasonFor = async (id: string) => (await rl.question(`Why set ${id} aside? (one line, kept in the record): `)).trim() || "no reason given";

// 0. A build that passed, but that no passing check shows doing real work (P124, G108).
for (const q of openRelease) {
  console.log("\n" + releaseSheet(q) + "\n");
  let answer = "";
  while (answer !== "r" && answer !== "b") answer = (await rl.question("r = release it (it goes live as it is), b = rebuild (one more build attempt): ")).trim().toLowerCase();
  if (answer === "b") {
    const reason = (await rl.question("What should the coding agent fix? (one line, sent to it as feedback): ")).trim() || "no reason given";
    answerRelease(releaseFile, q.version, "rebuild", who, reason);
    console.log(`Rebuild asked for ${q.version}.`);
  } else {
    answerRelease(releaseFile, q.version, "release", who, "released");
    console.log(`${q.version} released.`);
  }
}

// 1. Checks that keep blocking a build.
for (const entry of openStuck) {
  const c = cases.find((x) => x.id === entry.id);
  if (!c) continue;
  console.log(`\n# Check ${c.id} is the only failure on two builds in a row\n`);
  console.log(moneyReviewSheet([{ ...c, money: true }], { [c.id]: entry.warnings }));
  console.log("What the app did instead:");
  for (const e of entry.errors) console.log(`- ${e}`);
  console.log("\nSituation the check sets up:");
  console.log(JSON.stringify(c.fixtures, null, 2).slice(0, 3000));
  let answer = "";
  while (answer !== "k" && answer !== "s") answer = (await rl.question(`k = keep it (it goes on blocking), s = set it aside (it stops gating): `)).trim().toLowerCase();
  if (answer === "s") {
    const reason = await reasonFor(c.id);
    setAside(cases, [c.id], who, reason, file);
    answerStuck(stuckFile, c.id, "set_aside", who, reason);
  } else answerStuck(stuckFile, c.id, "keep", who, "kept");
}

// 2. Money checks that wait for a decision.
const approved: string[] = [];
let aside = 0;
for (const id of waiting) {
  const c = cases.find((x) => x.id === id)!;
  console.log("\n" + moneyReviewSheet([c], warnings));
  console.log("Situation the check sets up (what the world's reading tools answer):");
  console.log(JSON.stringify(c.fixtures, null, 2).slice(0, 3000));
  const answer = (await rl.question(`Approve ${id} (fingerprint ${caseHash(c)})? y = approve, n = set aside: `)).trim().toLowerCase();
  if (answer === "y" || answer === "yes") approved.push(id);
  else {
    setAside(cases, [id], who, await reasonFor(id), file);
    aside++;
    console.log(`${id} set aside: it will not gate this build.`);
  }
}
rl.close();
approve(cases, approved, who, file);
console.log(`\nApproved ${approved.length}, set aside ${aside}, of ${waiting.length} money checks. Recorded in ${file}.`);
