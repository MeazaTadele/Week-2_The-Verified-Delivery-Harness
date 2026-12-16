import { test } from "node:test";
import assert from "node:assert/strict";
import { gateFeedback } from "../src/feedback.ts";

const failed = [
  { rules: ["P1", "P2"], errors: ["expected tickets_reply {\"body\":{\"contains\":\"P1\"}} 1 time(s), saw 0"] },
  { rules: ["P3", "P1"], errors: ["step 1 (ticket.created): expected status handled, got rejected"] },
];

test("default feedback names the failed rules once each, and nothing from the checks", () => {
  const text = gateFeedback(failed);
  assert.match(text, /P1, P2, P3/);
  assert.doesNotMatch(text, /expected|tickets_reply|handled|rejected|saw 0/);
});

test("full feedback (trial only) adds the check messages", () => {
  assert.match(gateFeedback(failed, "full"), /expected status handled/);
});

import { isPerMinuteQuota } from "../src/builder.ts";

test("a 429 quota answer is waited for; a 503 high-demand answer is not", () => {
  assert.equal(isPerMinuteQuota('{"code": 429, "message": "You exceeded your current quota"}'), true);
  assert.equal(isPerMinuteQuota('{"code": 503, "message": "This model is currently experiencing high demand"}'), false);
  assert.equal(isPerMinuteQuota(undefined), false);
});

test("a check that failed only on its repeat is not reported as a broken rule (D-4)", () => {
  const text = gateFeedback([
    { rules: ["R5", "R9"], errors: ["expected status deferred, got handled"], attempts: [true, false] },
    { rules: ["R7"], errors: ["reply wording"], attempts: [false, false] },
  ]);
  assert.match(text, /does not yet follow these rules from MOLD\.md: R7\./);
  assert.doesNotMatch(text, /follow these rules[^\n]*R5/);
  assert.match(text, /rules R5, R9\) passed the first time/);
  assert.match(text, /memory kept from an earlier delivery/);
  // The repeat note never names the situation the check sets up.
  assert.doesNotMatch(text, /deferred|handled/);
});

test("with only repeat failures, no rule is called broken", () => {
  const text = gateFeedback([{ rules: ["R5"], errors: ["x"], attempts: [true, false] }]);
  assert.doesNotMatch(text, /does not yet follow/);
  assert.match(text, /passed the first time/);
});
