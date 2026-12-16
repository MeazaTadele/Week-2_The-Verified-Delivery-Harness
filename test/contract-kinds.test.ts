// Practice run 4 fixes (16 Dec): scheduled jobs, the contract's payload shapes, relay timing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ensureContractKinds, CONTRACT_KINDS, type Mold } from "../src/mold.ts";
import { askedAboutSchedules } from "../src/discovery.ts";
import { deliveriesMarkdown } from "../src/builder.ts";
import { itemLag } from "../src/relay.ts";

const mold = (): Mold => ({
  product_id: "p", version: 1, client_name: "c", purpose: "refunds",
  rules: [
    { id: "R1", text: "Refund what the ticket asks.", source: { kind: "request" } },
    { id: "R2", text: "On schedule.weekly_report, post the week's refund total to #team.", source: { kind: "answer", persona_id: "ana", question_n: 3 } },
  ],
  decisions: [{ id: "D1", text: "no schedule.<name> job is implemented", reason: "nobody asked", source: { kind: "default", reason: "x" } }],
  success: [], services: [],
  delivery_kinds: [{ kind: "ticket.created", meaning: "a ticket" }, { kind: "schedule.weekly_report", meaning: "weekly" }],
  open_questions: [], changes: [],
});

test("every contract kind is listed, and a scheduled job nobody described gets a default rule (G65)", () => {
  const m = mold();
  ensureContractKinds(m);
  for (const k of CONTRACT_KINDS) assert.ok(m.delivery_kinds.some((d) => d.kind === k.kind), k.kind);
  const daily = m.rules.find((r) => r.text.includes("schedule.daily_summary"));
  assert.ok(daily, "a rule for schedule.daily_summary");
  assert.equal(daily!.source.kind, "default");
  assert.match(daily!.text, /answer "handled"/);
  assert.match(daily!.text, /Never answer "rejected"/);
  // The rule discovery wrote for weekly_report is kept, not replaced or doubled.
  assert.equal(m.rules.filter((r) => r.text.includes("schedule.weekly_report")).length, 1);
  assert.equal(m.rules.find((r) => r.text.includes("schedule.weekly_report"))!.id, "R2");
  // New ids follow on and are unique.
  const ids = m.rules.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ids.includes("R3"));
  // Running it again changes nothing.
  const before = JSON.stringify(m);
  ensureContractKinds(m);
  assert.equal(JSON.stringify(m), before);
});

test("discovery notices when nobody was asked about scheduled jobs (G65)", () => {
  const qa = (question: string) => ({ n: 1, persona_id: "a", question, answer: "x" });
  assert.equal(askedAboutSchedules([qa("What is the refund limit?")]), false);
  assert.equal(askedAboutSchedules([qa("What should the daily summary contain?")]), true);
  assert.equal(askedAboutSchedules([qa("Is there a scheduled job we must run?")]), true);
});

test("DELIVERIES.md carries the contract's exact shapes, including refund.settled status settled (G66)", () => {
  const text = deliveriesMarkdown([{ kind: "ticket.created", meaning: "a ticket" }]);
  assert.match(text, /status "settled"/);
  assert.match(text, /schedule\.daily_summary/);
  assert.match(text, /never answer "rejected"/);
});

test("a relay item's lag is our clock minus Sim Hours' sent_at (G67)", () => {
  const now = Date.parse("2026-12-16T10:15:19.228Z");
  assert.equal(itemLag({ sent_at: "2026-12-16T10:13:49.574000+00:00" }, now), 89_654);
  assert.equal(itemLag({}, now), null);
  assert.equal(itemLag({ sent_at: "not a date" }, now), null);
});
