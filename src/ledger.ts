// The ledger: one line for every stage run of every product (brief item 4).
//
// Fields the brief asks for: product, stage, harness, model, tokens, cost, time, outcome, commit.
// We add the order and run they belong to, and when the stage started and ended.
//
// Numbers in the ledger are never typed by a person: tokens come from what the model
// provider reported, time from the clock, cost is worked out by costOf() below.
// Files: ledger/<product_id>.jsonl, one JSON object per line, appended in order.

import { appendFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";

export type Usage = {
  input_tokens: number; // as reported by the provider
  output_tokens: number;
  cached_input_tokens?: number;
};

// Prices in US dollars per million tokens, from the provider's price list.
export type Price = { input: number; output: number; cached_input?: number };

export type LedgerEntry = {
  product_id: string;
  order_id: string;
  run_id: string;
  stage: string; // e.g. discovery, examiner, analyse, plan, implement, evaluate, gate, deploy
  harness: string; // the coding harness that ran the stage ("none" for plain model calls)
  model: string; // "none" for stages with no model
  usage: Usage;
  cost_usd: number | null; // null when the model's price is not known
  cost_note: string; // how the cost was worked out, or why it is missing
  started_at: string; // ISO time
  ended_at: string;
  seconds: number;
  outcome: "passed" | "failed" | "error" | "stopped";
  commit: string | null; // the product commit the stage made, if any
  note: string;
};

export const NO_USAGE: Usage = { input_tokens: 0, output_tokens: 0 };

// Cost = tokens × price. Cached input tokens are charged at the cached price when one is given.
export function costOf(model: string, usage: Usage, prices: Record<string, Price>): { cost: number | null; note: string } {
  if (model === "none") return { cost: 0, note: "no model used" };
  const price = prices[model];
  if (!price) return { cost: null, note: `no price recorded for ${model}` };
  const cached = usage.cached_input_tokens ?? 0;
  const uncached = usage.input_tokens - cached;
  const cachedPrice = price.cached_input ?? price.input;
  const cost = (uncached * price.input + cached * cachedPrice + usage.output_tokens * price.output) / 1_000_000;
  return { cost, note: "list price × tokens reported by the provider" };
}

export class Ledger {
  readonly dir: string;
  private prices: Record<string, Price>;

  constructor(dir: string, prices: Record<string, Price>) {
    this.dir = dir;
    this.prices = prices;
    mkdirSync(dir, { recursive: true });
  }

  // Runs one stage, times it, and writes its ledger line whatever happens.
  // The stage function returns what it learned: usage, outcome, commit.
  async stage<T>(
    info: { product_id: string; order_id: string; run_id: string; stage: string; harness: string; model: string },
    work: () => Promise<{ value: T; usage?: Usage; outcome?: LedgerEntry["outcome"]; commit?: string | null; note?: string }>,
  ): Promise<T> {
    const started = new Date();
    let usage = NO_USAGE;
    let outcome: LedgerEntry["outcome"] = "error";
    let commit: string | null = null;
    let note = "";
    try {
      const result = await work();
      usage = result.usage ?? NO_USAGE;
      outcome = result.outcome ?? "passed";
      commit = result.commit ?? null;
      note = result.note ?? "";
      return result.value;
    } catch (error) {
      note = (error as Error).message;
      throw error;
    } finally {
      const ended = new Date();
      const { cost, note: costNote } = costOf(info.model, usage, this.prices);
      this.write({
        ...info,
        usage,
        cost_usd: cost,
        cost_note: costNote,
        started_at: started.toISOString(),
        ended_at: ended.toISOString(),
        seconds: (ended.getTime() - started.getTime()) / 1000,
        outcome,
        commit,
        note,
      });
    }
  }

  write(entry: LedgerEntry): void {
    appendFileSync(join(this.dir, `${entry.product_id}.jsonl`), JSON.stringify(entry) + "\n");
  }

  read(productId: string): LedgerEntry[] {
    const path = join(this.dir, `${productId}.jsonl`);
    if (!existsSync(path)) return [];
    return readFileSync(path, "utf8")
      .split("\n")
      .filter((line) => line.trim())
      .map((line) => JSON.parse(line) as LedgerEntry);
  }
}
