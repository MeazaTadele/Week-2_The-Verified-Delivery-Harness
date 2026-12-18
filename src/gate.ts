// The gate (brief item 5): a version is released only when its checks pass.
//
//   1. generate the test files from the check cases (data -> code, D10);
//   2. run them against the version, one file at a time (they share one practice world);
//   3. a case passes only if every attempt passes (money cases have several attempts);
//   4. write a gate record: every case, every attempt, which rules have no check, the verdict.
//
// Verdict: release only if every case passed every attempt (proposal P11), and, when an
// approvals file is given, every money check has Meaza's approval of its current text (D13).
// Rules with no check are listed in the record but do not block the release.

import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { CheckCase } from "./checks/case.ts";
import { generateTests } from "./checks/generate.ts";
import { pendingApprovals } from "./check-review.ts";

const REPORTER = fileURLToPath(new URL("./checks/reporter.ts", import.meta.url));

export type GateInput = {
  product_id: string;
  version: string;
  cases: CheckCase[];
  ruleIds: string[]; // every rule in the mold, to find rules with no check
  appUrl: string;
  worldUrl: string;
  generatedDir: string; // where the generated tests go (in the checks store, away from the builders)
  recordsDir: string; // where gate records are written
  moneyRepeats: number;
  label?: string; // e.g. "mutant-3", written into the record's file name
  approvalsFile?: string; // if given, money checks must be approved by a person (D13)
  webhookKinds?: string[]; // kinds the world sends as webhooks, from the mold (P118)
};

export type CaseResult = { id: string; rules: string[]; money: boolean; attempts: boolean[]; passed: boolean; errors: string[] };

export type GateRecord = {
  product_id: string;
  version: string;
  started_at: string;
  ended_at: string;
  money_repeats: number;
  cases: CaseResult[];
  rules_without_check: string[];
  waiting_for_approval: string[];
  passed: boolean;
  verdict: "release" | "block";
  reason: string;
};

type Line = { passed: boolean; name: string; error?: string };

// The test run gets our settings, minus NODE_TEST_CONTEXT: if the gate itself runs inside a test,
// Node would otherwise refuse to start a second test run.
function cleanEnv(extra: Record<string, string>): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env, ...extra };
  delete env.NODE_TEST_CONTEXT;
  return env;
}

function runTests(files: string[], env: Record<string, string>): Promise<Line[]> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      ["--test", "--test-concurrency=1", `--test-reporter=${pathToFileURL(REPORTER).href}` /* a file:// URL: on Windows Node reads "C:\\..." as a URL with the scheme "c:" (C13) */, ...files],
      { env: cleanEnv(env), stdio: ["ignore", "pipe", "pipe"] },
    );
    let out = "";
    let err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", reject);
    child.on("close", () => {
      const lines = out
        .split("\n")
        .filter((l) => l.startsWith("{"))
        .map((l) => JSON.parse(l) as Line);
      if (!lines.length && err) reject(new Error(`test run failed: ${err.slice(0, 500)}`));
      else resolve(lines);
    });
  });
}

export async function runGate(input: GateInput): Promise<GateRecord> {
  const started = new Date();
  const files = generateTests(input.cases, input.generatedDir, input.moneyRepeats);
  const lines = await runTests(files, { CHECK_APP_URL: input.appUrl, CHECK_WORLD_URL: input.worldUrl, CHECK_WEBHOOK_KINDS: (input.webhookKinds ?? []).join(",") });

  const cases: CaseResult[] = input.cases.map((c) => {
    const mine = lines.filter((l) => l.name.startsWith(`${c.id} :: attempt`));
    const attempts = mine.map((l) => l.passed);
    return {
      id: c.id,
      rules: c.rules,
      money: c.money,
      attempts,
      // A case with no reported attempt did not run: it counts as failed.
      passed: attempts.length > 0 && attempts.every(Boolean),
      errors: mine.filter((l) => !l.passed).map((l) => l.error ?? "failed"),
    };
  });

  const covered = new Set(input.cases.flatMap((c) => c.rules));
  const rulesWithoutCheck = input.ruleIds.filter((r) => !covered.has(r));
  const passed = cases.length > 0 && cases.every((c) => c.passed);
  const failedIds = cases.filter((c) => !c.passed).map((c) => c.id);
  const waiting = input.approvalsFile ? pendingApprovals(input.cases, input.approvalsFile) : [];
  const release = passed && waiting.length === 0;

  const record: GateRecord = {
    product_id: input.product_id,
    version: input.version,
    started_at: started.toISOString(),
    ended_at: new Date().toISOString(),
    money_repeats: input.moneyRepeats,
    cases,
    rules_without_check: rulesWithoutCheck,
    waiting_for_approval: waiting,
    passed,
    verdict: release ? "release" : "block",
    reason: release
      ? `all ${cases.length} checks passed every attempt`
      : passed
        ? `checks passed, but these money checks wait for a person's approval: ${waiting.join(", ")}`
        : cases.length === 0
        ? "no checks to run"
        : `failed: ${failedIds.join(", ")}`,
  };

  mkdirSync(input.recordsDir, { recursive: true });
  const name = `${input.product_id}-${input.version}${input.label ? `-${input.label}` : ""}-${started.getTime()}.json`;
  writeFileSync(join(input.recordsDir, name), JSON.stringify(record, null, 2));
  return record;
}
