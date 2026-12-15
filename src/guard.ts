// Guiderails for a run (brief item 9): a budget and a kill switch.
//
//   Budget:      each Sim Hours run has a limit in US dollars. Every model call's cost is
//                charged to its run. Once the limit is reached, no more work starts.
//   Kill switch: stops all work at once. Either call kill(), or create a file named KILL
//                in the data folder (for example: touch runtime/KILL) from any terminal.
//
// Work checks mayContinue() before each stage and each model call.

import { existsSync } from "node:fs";
import { join } from "node:path";

export class StopWork extends Error {}

export class Guard {
  private spent = new Map<string, number>(); // run_id -> dollars spent
  private killed = false;
  private limitUsd: number;
  private killFile: string;

  constructor(limitUsd: number, dataDir: string) {
    this.limitUsd = limitUsd;
    this.killFile = join(dataDir, "KILL");
  }

  charge(runId: string, usd: number | null): void {
    // An unknown cost (no price recorded) is charged as 0 and shows as null in the ledger.
    this.spent.set(runId, (this.spent.get(runId) ?? 0) + (usd ?? 0));
  }

  spentOn(runId: string): number {
    return this.spent.get(runId) ?? 0;
  }

  kill(): void {
    this.killed = true;
  }

  isKilled(): boolean {
    return this.killed || existsSync(this.killFile);
  }

  // Throws StopWork if the kill switch is on or the run's budget is used up.
  mayContinue(runId: string): void {
    if (this.isKilled()) throw new StopWork("kill switch is on");
    if (this.spentOn(runId) >= this.limitUsd) {
      throw new StopWork(`budget of $${this.limitUsd} for run ${runId} is used up`);
    }
  }
}
