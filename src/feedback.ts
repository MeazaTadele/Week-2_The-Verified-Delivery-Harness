// What the builder is told after the gate blocks a build.
//
// The checks are a holdout: the building agent must never see them (CLAUDE.md, brief item 5).
// A failure message such as "expected tickets_reply body containing P1" would hand the agent
// the check itself, and it could then write code that passes that one case without following
// the rule ("agents learn the checks"). So by default (P24) the feedback names only the RULES
// whose checks failed, and asks the agent to re-read them in MOLD.md. Nothing about the
// situation, the expected result or the observed calls is passed on.
//
// "full" exists only so the trial can measure what the safer level costs; it is not used
// by the pipeline unless Meaza decides otherwise.
import type { CaseResult } from "./gate.ts";

export type FeedbackLevel = "rules" | "full";

export function gateFeedback(failed: Pick<CaseResult, "rules" | "errors">[], level: FeedbackLevel = "rules"): string {
  const rules = [...new Set(failed.flatMap((c) => c.rules))].sort();
  const lines = [
    "# What failed on the last attempt",
    "",
    `Hidden checks found that the app does not yet follow these rules from MOLD.md: ${rules.join(", ")}.`,
    "Re-read each of these rules word for word and change product.ts so every decision follows them,",
    "including the status the delivery returns, the ticket status, and what the reply says.",
    "Do not write code for one particular ticket or order: follow the rule for every case.",
    "",
  ];
  if (level === "full") {
    lines.push("## Details (trial only)", "");
    for (const c of failed) for (const e of c.errors) lines.push(`- (${c.rules.join(", ")}) ${e}`);
    lines.push("");
  }
  return lines.join("\n");
}
