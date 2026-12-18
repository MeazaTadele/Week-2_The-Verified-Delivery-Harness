// P124 (G108): a release that no passing check shows doing real work waits for a person.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { CheckCase } from "../src/checks/case.ts";
import { actingChecks, answerRelease, askRelease, attemptOf, readRelease, releaseDecision, releaseSheet } from "../src/release-question.ts";

const changing = new Set(["payments_refund", "payments_issue_credit", "helpdesk_reply", "helpdesk_set_status", "teamchat_post", "subscription_skip"]);
const check = (id: string, expect: { tool: string; times: number }[]): CheckCase => ({
  id, title: id, rules: ["R1"], money: false, fixtures: {},
  steps: [{ kind: "ticket.created", payload: { ticket_id: "t-1" }, virtual_now: "2026-03-02T10:00:00Z" }] as CheckCase["steps"],
  expect: expect.map((e) => ({ tool: e.tool, match: {}, times: e.times })) as CheckCase["expect"],
});

test("Larkspur run 1's last gate: every passing check could be passed by an app that does nothing", () => {
  const passed = [
    check("spoiled-item-no-photo", [{ tool: "helpdesk_reply", times: 1 }, { tool: "payments_issue_credit", times: 0 }]),
    check("contract-daily-summary-is-handled", [{ tool: "teamchat_post", times: 0 }]),
  ];
  assert.deepEqual(actingChecks(passed, changing), []);
});

test("a check that expects a refund, a credit or a box change counts as real work", () => {
  assert.deepEqual(actingChecks([check("missing-item-refund", [{ tool: "payments_refund", times: 1 }])], changing), ["missing-item-refund"]);
  assert.deepEqual(actingChecks([check("skip", [{ tool: "subscription_skip", times: 1 }])], changing), ["skip"]);
});

test("replies, statuses and posts alone are not real work", () => {
  assert.deepEqual(actingChecks([check("reply", [{ tool: "helpdesk_reply", times: 1 }, { tool: "helpdesk_set_status", times: 1 }, { tool: "teamchat_post", times: 1 }])], changing), []);
});

test("a reading tool is never counted, even if a check expects it", () => {
  assert.deepEqual(actingChecks([check("read", [{ tool: "orders_get", times: 1 }])], changing), []);
});

test("the question is written, answered and read back by version", () => {
  const file = join(mkdtempSync(join(tmpdir(), "release-")), "release.json");
  askRelease(file, { version: "1.0.0-try-2", attempt: 2, max_attempts: 4, passed: [], set_aside: ["missing-item-refund"], rules_without_check: ["R8"] });
  assert.equal(releaseDecision(file, "1.0.0-try-2"), null);
  answerRelease(file, "1.0.0-try-2", "rebuild", "meaza", "it never refunds");
  assert.equal(releaseDecision(file, "1.0.0-try-2")?.decision, "rebuild");
  assert.equal(releaseDecision(file, "1.0.0-try-2")?.reason, "it never refunds");
  assert.equal(readRelease(file).length, 1);
});

test("the sheet warns on the last attempt that a rebuild means no app goes live", () => {
  const q = { version: "1.0.0-try-4", attempt: 4, max_attempts: 4, asked_at: "", passed: [], set_aside: [], rules_without_check: ["R8"] };
  assert.match(releaseSheet(q), /NO app goes live/);
  assert.doesNotMatch(releaseSheet({ ...q, attempt: 2 }), /NO app goes live/);
  assert.equal(attemptOf("1.0.0-try-3"), 3);
  assert.equal(attemptOf("1.1.0"), 1);
});

// P125: a paid key with its limit used up moves the builder to the next (free) model.
import { OUT_OF_CREDIT } from "../src/builder.ts";
test("OpenRouter's out-of-credit answers are recognised, other errors are not", () => {
  assert.ok(OUT_OF_CREDIT.test("402 This request requires more credits, or fewer max_tokens"));
  assert.ok(OUT_OF_CREDIT.test("403 Key limit exceeded"));
  assert.ok(!OUT_OF_CREDIT.test("429 rate limit exceeded, retry in 10s"));
  assert.ok(!OUT_OF_CREDIT.test("401 User not found"));
});
