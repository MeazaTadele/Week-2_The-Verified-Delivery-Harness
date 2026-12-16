// Mutation testing: plant bugs on purpose and see which ones the checks catch
// (brief: "How would you know your checks are weak?"; Final 3 rubric: "a record shows
// which planted bugs the checks caught").
//
// A planted bug ("mutant") is one small change to one place in the app's code:
//   >  becomes >=,   >= becomes >,   <  becomes <=,   <= becomes <,
//   === becomes !==,   && becomes ||,   a number n becomes n + 1.
// Each mutant runs as its own app version; the gate runs the same checks against it.
// Caught = the gate blocked it. Survived = the checks did not notice: a sign of a weak check.

import { cpSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import type { Deployer } from "./deploy.ts";
import type { GateInput } from "./gate.ts";
import { runGate } from "./gate.ts";

export type Mutant = { id: string; file: string; index: number; from: string; to: string; line: number };

const OPERATORS: { pattern: RegExp; to: (m: string) => string }[] = [
  { pattern: /(?<![=!<>])>(?![=>])/g, to: () => ">=" },
  { pattern: />=/g, to: () => ">" },
  { pattern: /(?<![=!<>])<(?![=<])/g, to: () => "<=" },
  { pattern: /<=/g, to: () => "<" },
  { pattern: /===/g, to: () => "!==" },
  { pattern: /&&/g, to: () => "||" },
  { pattern: /(?<![\w.])\d+(\.\d+)?(?![\w.])/g, to: (m) => String(Number(m) + 1) },
];

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "node_modules" || name === "data" || name.startsWith(".")) return [];
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.(m?js|ts)$/.test(name) ? [path] : [];
  });
}

// Every place a bug could be planted. Comment lines are skipped.
export function findMutants(appDir: string): Mutant[] {
  const found: Mutant[] = [];
  for (const path of sourceFiles(appDir)) {
    const text = readFileSync(path, "utf8");
    for (const op of OPERATORS) {
      for (const m of text.matchAll(op.pattern)) {
        const index = m.index ?? 0;
        const lineStart = text.lastIndexOf("\n", index) + 1;
        const lineText = text.slice(lineStart, text.indexOf("\n", index) === -1 ? undefined : text.indexOf("\n", index));
        if (lineText.trim().startsWith("//") || lineText.includes("import ")) continue;
        found.push({
          id: "",
          file: relative(appDir, path),
          index,
          from: m[0],
          to: op.to(m[0]),
          line: text.slice(0, index).split("\n").length,
        });
      }
    }
  }
  return found.map((m, i) => ({ ...m, id: `m${i + 1}` }));
}

// Picks `count` mutants spread evenly over all of them, so the choice is repeatable.
export function pickMutants(all: Mutant[], count: number): Mutant[] {
  if (all.length <= count) return all;
  const step = all.length / count;
  return Array.from({ length: count }, (_, i) => all[Math.floor(i * step)]);
}

export function applyMutant(appDir: string, mutant: Mutant): string {
  const copy = mkdtempSync(join(tmpdir(), `mutant-${mutant.id}-`));
  cpSync(appDir, copy, { recursive: true });
  const path = join(copy, mutant.file);
  const text = readFileSync(path, "utf8");
  writeFileSync(path, text.slice(0, mutant.index) + mutant.to + text.slice(mutant.index + mutant.from.length));
  return copy;
}

export type MutationRecord = {
  product_id: string;
  version: string;
  at: string;
  mutants: (Mutant & { caught: boolean; failed_checks: string[] })[];
  caught: number;
  survived: number;
};

export async function runMutationTesting(options: {
  appDir: string;
  appEnv: Record<string, string>;
  deployer: Deployer;
  gate: Omit<GateInput, "appUrl" | "label">;
  count: number;
}): Promise<MutationRecord> {
  const chosen = pickMutants(findMutants(options.appDir), options.count);
  const results: MutationRecord["mutants"] = [];

  for (const mutant of chosen) {
    const dir = applyMutant(options.appDir, mutant);
    const productId = `${options.gate.product_id}-mutant`;
    let caught: boolean;
    let failedChecks: string[];
    try {
      let url: string | null = null;
      try {
        url = (await options.deployer.start(productId, mutant.id, dir, options.appEnv)).url;
      } catch {
        // A mutant that will not even start (or never becomes healthy) cannot be released: caught.
      }
      if (url === null) {
        caught = true;
        failedChecks = ["did not start"];
      } else {
        // If the gate itself breaks, that is an error, not a caught bug: let it stop the run.
        const record = await runGate({ ...options.gate, appUrl: url, label: `mutant-${mutant.id}` });
        caught = !record.passed;
        failedChecks = record.cases.filter((c) => !c.passed).map((c) => c.id);
      }
    } finally {
      await options.deployer.stop(productId, mutant.id); // wait for the exit: Windows locks a running app's folder (C13)
      // On Windows a folder stays locked for a moment after its app stops, so try again for a few seconds (C13).
      rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    }
    results.push({ ...mutant, caught, failed_checks: failedChecks });
  }

  const record: MutationRecord = {
    product_id: options.gate.product_id,
    version: options.gate.version,
    at: new Date().toISOString(),
    mutants: results,
    caught: results.filter((r) => r.caught).length,
    survived: results.filter((r) => !r.caught).length,
  };
  mkdirSync(options.gate.recordsDir, { recursive: true });
  writeFileSync(
    join(options.gate.recordsDir, `mutation-${record.product_id}-${record.version}-${Date.now()}.json`),
    JSON.stringify(record, null, 2),
  );
  return record;
}
