// The build loop (P25, P29, P30): build → practice run → gate, up to maxAttempts times.
//
//   1. Pi builds (or fixes) the app.                         src/builder.ts
//   2. The app is started and sent sample deliveries on the
//      practice copy. A crash or failed call goes straight
//      back to the builder, without spending a gate run.    src/practice-run.ts
//   3. The gate runs the hidden checks.                      src/gate.ts
//   4. If the gate blocks, the builder gets the failed RULES
//      (never the checks) plus the practice report.          src/feedback.ts
//
// The best attempt so far (most checks passed) is kept. The next attempt starts from the best
// version, not from a worse last one, and the loop ends with the best version in the folder.
import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { build, type BuildResult } from "./builder.ts";
import { gateFeedback, type FeedbackLevel } from "./feedback.ts";
import { type PracticeLine, type PracticeReport } from "./practice-run.ts";
import type { CaseResult } from "./gate.ts";

export type GateOutcome = { verdict: string; passed: number; total: number; failed: CaseResult[]; cases: CaseResult[] };
export type RunningApp = { url: string; dataDir: string; stop: () => void | Promise<void> };

export type AttemptRecord = {
  attempt: number; version: string; model: string; build_seconds: number; build: BuildResult["runs"];
  problems: string[]; practice: PracticeLine[]; practice_problems: string[]; practice_misses: string[];
  gate: { verdict: string; passed: number; total: number; cases: { id: string; rules: string[]; passed: boolean; errors: string[] }[] } | null;
  kept_as_best: boolean;
};

// The files the agent may change: only these are saved and restored as "the best version".
const PRODUCT_FILES = ["product.ts", "product"];

export async function buildLoop(options: {
  dir: string; agentDir: string; maxAttempts: number; versionPrefix: string;
  worldRead?: { url: string; token: string };
  practice: (app: RunningApp, tag: string) => Promise<PracticeReport>; // practiceFromDeliveries or practiceFromSamples
  deploy: (version: string) => Promise<RunningApp>;
  gate: (app: RunningApp, version: string) => Promise<GateOutcome>;
  feedbackLevel?: FeedbackLevel; chain?: string[]; log?: (m: string) => void;
  // A check that keeps blocking (G55, P60, P109): asked, one by one, when the same 1 to 3 checks are
  // the only failures on two gate runs in a row. Answers true if a person set it aside; the gate then runs again at once
  // on the same build (the gate leaves set-aside checks out).
  onStuck?: (failed: CaseResult) => Promise<boolean>;
}): Promise<{ attempts: AttemptRecord[]; best: AttemptRecord | null; released: boolean }> {
  const log = options.log ?? (() => {});
  const bestDir = join(options.dir, "..", "best-version");
  const attempts: AttemptRecord[] = [];
  let best: AttemptRecord | null = null;
  let feedback: string | undefined;
  let bestFailed: CaseResult[] = [];
  const reports = new Map<number, string>(); // attempt -> its practice report, for feedback
  let lastFailedKey: string | null = null; // the ids of the failed checks on the last gate run (1 to STUCK_MAX)

  for (let n = 1; n <= options.maxAttempts; n++) {
    const version = `${options.versionPrefix}-${n}`;
    const t0 = Date.now();
    const result = await build({ dir: options.dir, agentDir: options.agentDir, feedback, chain: options.chain, worldRead: options.worldRead, log });
    const record: AttemptRecord = {
      attempt: n, version, model: result.model, build_seconds: (Date.now() - t0) / 1000, build: result.runs,
      problems: result.problems, practice: [], practice_problems: [], practice_misses: [], gate: null, kept_as_best: false,
    };
    attempts.push(record);
    log(`attempt ${n}: built with ${result.model} in ${record.build_seconds}s; problems: ${result.problems.join("; ") || "none"}`);
    if (result.model === "none") break; // every model busy: another try now would fail the same way

    if (result.problems.length) {
      // The builder fixes the code it just wrote (feedback is about that code), so nothing is restored here.
      feedback = ["# What failed on the last attempt", "", "The app did not load:", "", ...result.problems.map((p) => `- ${p}`), ""].join("\n");
      continue;
    }

    let app = await options.deploy(version);
    try {
      const report = await options.practice(app, version);
      record.practice = report.lines;
      record.practice_problems = report.crashes;
      record.practice_misses = report.misses;
      reports.set(n, report.markdown);
      log(`attempt ${n}: practice run: ${report.crashes.length ? report.crashes.length + " crash(es)" : "no crashes"}${report.misses.length ? `, ${report.misses.length} sample miss(es)` : ""}`);
      if (report.crashes.length) {
        // A crash is fixed first; the gate is not run on an app that crashes on sample data.
        feedback = ["# What failed on the last attempt", "", "Your app crashed or a world call failed during practice. Fix these first:", "",
          ...report.crashes.map((p) => `- ${p}`), "", report.markdown].join("\n");
        continue;
      }
      let gate = await options.gate(app, version);
      // Checks that keep blocking (G55, P60; widened to up to 3 checks by P109, G93): asked when the
      // same failed checks (1 to 3 of them) fail on two gate runs in a row. On the graded Halden
      // retry the same 3 checks failed twice and nobody was asked, so the order failed.
      const failedKey = gate.failed.map((f) => f.id).sort().join(",");
      if (gate.failed.length >= 1 && gate.failed.length <= STUCK_MAX && failedKey === lastFailedKey && options.onStuck) {
        log(`attempt ${n}: ${gate.failed.length === 1 ? `check ${failedKey} is the only failure` : `checks ${failedKey} are the only failures`} for the second time in a row; asking a person`);
        let setAside = false;
        for (const f of gate.failed) if (await options.onStuck(f)) setAside = true;
        if (setAside) {
          // Start the same build again with empty memory first (P98, G81). Practice run 7: the
          // re-run reused the running app, which remembered the tickets of the first gate run,
          // correctly refused to handle them twice, and failed 0 of 3 checks it had just passed.
          await app.stop();
          app = await options.deploy(version);
          gate = await options.gate(app, version);
          log(`attempt ${n}: set aside by a person; gate run again on the same build`);
        }
      }
      lastFailedKey = gate.failed.length >= 1 && gate.failed.length <= STUCK_MAX ? gate.failed.map((f) => f.id).sort().join(",") : null;
      record.gate = { verdict: gate.verdict, passed: gate.passed, total: gate.total, cases: gate.cases.map((c) => ({ id: c.id, rules: c.rules, passed: c.passed, errors: c.errors.map((e) => e.slice(0, 300)) })) };
      log(`attempt ${n}: gate ${gate.verdict} (${gate.passed}/${gate.total} checks passed)`);
      if (!best || gate.passed > (best.gate?.passed ?? -1)) {
        saveBest(options.dir, bestDir);
        if (best) best.kept_as_best = false;
        record.kept_as_best = true;
        best = record;
        bestFailed = gate.failed;
      }
      if (gate.verdict === "release") return { attempts, best, released: true };
    } finally {
      // Wait until the app has exited: on Windows a running app locks its folder, and the next
      // step replaces files in it (C13).
      await app.stop();
    }
    // Build on the best version so far: if this attempt was worse, the next one starts from the
    // better code, and the feedback describes that code (its failed rules and its practice run).
    restoreBest(bestDir, options.dir, best);
    feedback = gateFeedback(bestFailed, options.feedbackLevel ?? "rules") + "\n" + (reports.get(best!.attempt) ?? "");
  }
  restoreBest(bestDir, options.dir, best);
  return { attempts, best, released: false };
}

const STUCK_MAX = 3;

function saveBest(dir: string, bestDir: string): void {
  rmSync(bestDir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  mkdirSync(bestDir, { recursive: true });
  for (const f of PRODUCT_FILES) if (existsSync(join(dir, f))) cpSync(join(dir, f), join(bestDir, f), { recursive: true });
}

function restoreBest(bestDir: string, dir: string, best: AttemptRecord | null): void {
  if (!best || !existsSync(bestDir)) return;
  for (const f of PRODUCT_FILES) {
    rmSync(join(dir, f), { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    if (existsSync(join(bestDir, f))) cpSync(join(bestDir, f), join(dir, f), { recursive: true });
  }
}
