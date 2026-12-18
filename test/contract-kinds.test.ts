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

import { stripChannelHash, dropUnusedLooseFields } from "../src/examiner.ts";
import { missingTopics } from "../src/discovery.ts";
import { CheckCase } from "../src/checks/case.ts";

const aCase = () => CheckCase.parse({
  id: "approval-above-limit", title: "t", rules: ["R1"], money: true,
  fixtures: { responses: [
    { tool: "payments_get", match: { order_id: "o1" }, result: { paid: 30000, remaining: 30000, currency: "USD", region: "EU-WEST" } },
  ] },
  steps: [{ kind: "ticket.created", payload: { ticket_id: "t1", order_id: "o1" }, virtual_now: "2026-06-01T10:00:00Z" }],
  expect: [
    { tool: "teamchat_request_approval", match: { channel: "#refund-approvals", amount: 25000 }, times: 1 },
    { tool: "helpdesk_reply", match: { ticket_id: "t1", text: { contains: "EU-WEST" } }, times: 1 },
  ],
});

test('checks lose the "#" in channel names, and the change is recorded (G68)', () => {
  const c = aCase();
  const adjusted: { id: string; note: string }[] = [];
  stripChannelHash(c, adjusted);
  assert.equal(c.expect[0].match.channel, "refund-approvals");
  assert.equal(adjusted.length, 1);
});

test("an invented field nothing expects is removed; one a check depends on stays, with a warning (G64)", () => {
  const c = aCase();
  const adjusted: { id: string; note: string }[] = [];
  const warnings: Record<string, string[]> = {};
  dropUnusedLooseFields(c, ["payments_get.currency", "payments_get.region"], adjusted, warnings);
  const result = (c.fixtures.responses[0] as { result: Record<string, unknown> }).result;
  assert.equal("currency" in result, false); // nothing expected "USD"
  assert.equal(result.region, "EU-WEST"); // the reply must contain it, so it stays
  assert.match(adjusted[0].note, /payments_get\.currency/);
  assert.match(warnings[c.id][0], /payments_get\.region/);
});

test("discovery's reminders name scheduled jobs, people never asked and the time zone, until covered (G65, G73, G74)", () => {
  const qa = (persona_id: string, question: string, answer = "x") => ({ n: 1, persona_id, question, answer });
  const keys = (c: ReturnType<typeof qa>[]) => missingTopics(c, ["rosa", "sam"]).map((t) => t.key);
  assert.deepEqual(keys([qa("rosa", "What is the limit?")]), ["schedules", "person:sam", "timezone"]);
  assert.deepEqual(keys([qa("rosa", "What does the daily summary contain?"), qa("sam", "Which time zone do you count days in?", "US Eastern")]), []);
});

import { inventedDefaults, removeInventedDefaults } from "../src/mold.ts";

test("a DEFAULT may not invent a business number; it becomes an open question (G57)", () => {
  const m = mold();
  m.rules.push({ id: "R3", text: "Refunds of 250 units or more wait for approval (see R1).", source: { kind: "default", reason: "a guess" } });
  m.rules.push({ id: "R4", text: "Replies quote the amount with 2 decimals and cite R1.", source: { kind: "default", reason: "style" } });
  m.rules.push({ id: "R5", text: "Approval above $150 in refund-approvals.", source: { kind: "default", reason: "the brief says so" } });
  m.rules.push({ id: "R6", text: "Above 15000 cents, ask first.", source: { kind: "default", reason: "the brief, in cents" } });
  const known = "The brief: any refund above $150 needs approval. Ana: refunds go back to the card.";
  assert.deepEqual(inventedDefaults(m, known), [{ id: "R3", numbers: ["250"] }]);
  assert.deepEqual(removeInventedDefaults(m, known), ["R3"]);
  assert.equal(m.rules.some((r) => r.id === "R3"), false);
  assert.match(m.open_questions.at(-1)!, /R3 was a DEFAULT with a number nobody gave \(250\)/);
});

// P118: a client whose world has no help desk, approvals or refunds gets none of Halden's kinds.
import { contractKindsFor, toolNotesFor } from "../src/mold.ts";
test("contract kinds and tool notes follow the client's tools", () => {
  const other = ["orders_list", "orders_get", "inventory_adjust", "crm_note"];
  const kinds = contractKindsFor(other).map((k) => k.kind);
  assert.ok(!kinds.includes("ticket.created") && !kinds.includes("approval.decided") && !kinds.includes("refund.settled"));
  assert.ok(kinds.includes("schedule.daily_summary"));
  assert.ok(!toolNotesFor(other).some((n) => n.includes("helpdesk_get_ticket") || n.includes("payments_refund")));
  const halden = ["helpdesk_get_ticket", "teamchat_request_approval", "payments_refund"];
  assert.deepEqual(contractKindsFor(halden).map((k) => k.kind), contractKindsFor().map((k) => k.kind));
  const m: Mold = { product_id: "p", version: 2, client_name: "c", purpose: "x", rules: [], decisions: [], success: [], delivery_kinds: [{ kind: "order.placed", meaning: "x" }], open_questions: [], changes: [] };
  ensureContractKinds(m, undefined, ["order.placed"]);
  assert.deepEqual(m.delivery_kinds.map((d) => d.kind), ["order.placed"]);
});
