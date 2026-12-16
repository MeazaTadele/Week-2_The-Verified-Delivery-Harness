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

export function gateFeedback(failed: (Pick<CaseResult, "rules" | "errors"> & { attempts?: boolean[] })[], level: FeedbackLevel = "rules"): string {
  // A check that passed its first run and failed only when the same situation came again (money
  // checks run twice, with fresh ids since P72) points at a different fault from a wrong decision:
  // the app's answer depends on something other than the delivery and the world's data, such as
  // memory kept from an earlier delivery. Practice run 3 told the builder that 8 rules were broken
  // when the first run of 5 of those checks had passed (D-4), so it tried to "fix" rules it followed.
  const repeatOnly = (c: { attempts?: boolean[] }) => !!c.attempts && c.attempts.length > 1 && c.attempts[0] === true;
  const rules = [...new Set(failed.filter((c) => !repeatOnly(c)).flatMap((c) => c.rules))].sort();
  const repeatRules = [...new Set(failed.filter(repeatOnly).flatMap((c) => c.rules))].filter((r) => !rules.includes(r)).sort();
  const lines = ["# What failed on the last attempt", ""];
  if (rules.length) {
    lines.push(
      `Hidden checks found that the app does not yet follow these rules from MOLD.md: ${rules.join(", ")}.`,
      "Re-read each of these rules word for word and change product.ts so every decision follows them,",
      "including the status the delivery returns, the ticket status, and what the reply says.",
      "Do not write code for one particular ticket or order: follow the rule for every case.",
      "",
    );
  }
  if (repeatRules.length || failed.some(repeatOnly)) {
    lines.push(
      `Some hidden checks${repeatRules.length ? ` (rules ${repeatRules.join(", ")})` : ""} passed the first time and failed when the same kind of`,
      "situation came again with NEW ticket and order ids. So a decision depends on something other than",
      "the delivery and the world's data, most likely memory kept from an earlier delivery (a Map, a Set,",
      "a variable). Decide from what the world says now (see AGENTS.md, rule 8), not from what the app remembers.",
      "",
    );
  }
  if (level === "full") {
    lines.push("## Details (trial only)", "");
    for (const c of failed) for (const e of c.errors) lines.push(`- (${c.rules.join(", ")}) ${e}`);
    lines.push("");
  }
  return lines.join("\n");
}
