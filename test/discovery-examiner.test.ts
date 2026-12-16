// Discovery and the examiner, with scripted stand-in models, against the practice world.

import { test, after } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { startPracticeWorld } from "../src/practice-world/world.ts";
import { copperleaf } from "../src/practice-world/scenario.ts";
import { connectWorld } from "../src/world-client.ts";
import { discover } from "../src/discovery.ts";
import { examine } from "../src/examiner.ts";
import { moldMarkdown } from "../src/mold.ts";
import { Guard } from "../src/guard.ts";
import type { ChatFn } from "../src/llm.ts";

const PORT = 18798;
const world = startPracticeWorld({ port: PORT, factoryToken: "f", appToken: "a", scenario: copperleaf, virtualNow: "2026-12-13T10:00:00Z" });
after(() => world.close());
const work = mkdtempSync(join(tmpdir(), "discovery-"));
const usage = { input_tokens: 100, output_tokens: 10 };

// A stand-in model that gives the prepared replies in order.
function scripted(replies: unknown[]): ChatFn {
  let i = 0;
  return async () => ({ text: JSON.stringify(replies[i++] ?? { done: true }), usage });
}

const order = { order_id: "o1", run_id: "r1", product_id: "copperleaf", client_name: "Copperleaf Books", request_text: "Refunds for damaged books." };

const goodMold = {
  purpose: "Refund books damaged on arrival.",
  rules: [
    { id: "R1", text: "Damaged on arrival, reported within 14 days of delivery (day 0): full refund.", source: { kind: "answer", persona_id: "lena", question_n: 1 } },
    { id: "R2", text: "Refund above $50 needs approval in #approvals; $50 exactly does not.", source: { kind: "answer", persona_id: "lena", question_n: 2 } },
    { id: "R3", text: "Replies are signed 'Copperleaf Books'.", source: { kind: "default", reason: "nobody said how to sign replies" } },
  ],
  decisions: [{ id: "D1", text: "Retry a failed service call twice", reason: "nobody said; keeps within the deadline", source: { kind: "default", reason: "not asked" } }],
};

test("discovery asks, logs every answer, and writes a mold whose sources check out", async () => {
  const w = await connectWorld(`http://localhost:${PORT}/mcp`, "f");
  const result = await discover({
    order,
    world: w,
    questioner: scripted([
      { persona_id: "lena", question: "What is your refund policy for damaged books, and how many days?" },
      { persona_id: "lena", question: "Is there an approval limit?" },
      { persona_id: "omar", question: "How do idempotency keys work for refunds?" },
      { done: true, why: "enough" },
    ]),
    moldWriter: scripted([goodMold]),
    guard: new Guard(1, work),
    conversationsDir: join(work, "conversations"),
    maxQuestions: 10,
  });
  await w.close();

  assert.equal(result.conversation.length, 3);
  assert.match(result.conversation[1].answer, /\$50/);
  const logged = readFileSync(join(work, "conversations", "copperleaf.jsonl"), "utf8").trim().split("\n");
  assert.equal(logged.length, 3);
  // The 3 rules the writer gave, plus one DEFAULT rule per contract scheduled job nobody described (G65).
  assert.equal(result.mold.rules.length, 6);
  assert.deepEqual(result.mold.rules.slice(3).map((r) => r.source.kind), ["default", "default", "default"]);
  // 4 questioner calls + 1 more after the one-time reminder about scheduled jobs (nobody asked) + 1 mold call
  assert.equal(result.usage.input_tokens, 600);
  assert.match(moldMarkdown(result.mold), /\*\*DEFAULT\*\*: nobody said how to sign replies/);
});

test("a mold citing a question nobody asked is refused", async () => {
  const w = await connectWorld(`http://localhost:${PORT}/mcp`, "f");
  const bad = { ...goodMold, rules: [{ id: "R1", text: "x", source: { kind: "answer", persona_id: "lena", question_n: 9 } }] };
  await assert.rejects(
    discover({
      order: { ...order, product_id: "bad" },
      world: w,
      questioner: scripted([{ done: true }]),
      moldWriter: scripted([bad, bad, bad]), // refused twice: the writer gets one more try with the problem named
      guard: new Guard(1, work),
      conversationsDir: join(work, "conversations"),
      maxQuestions: 10,
    }),
    /never asked/,
  );
  await w.close();
});

test("the examiner keeps valid cases and sets aside invalid ones with the reason", async () => {
  const w = await connectWorld(`http://localhost:${PORT}/mcp`, "f");
  const tools = await w.tools();
  await w.close();
  const mold = { ...goodMold, product_id: "copperleaf", version: 1, client_name: "Copperleaf Books", success: [], services: [], delivery_kinds: [], open_questions: [], changes: [] } as never;
  const validCase = {
    id: "exactly-50",
    title: "exactly $50: no approval",
    rules: ["R2"],
    money: true,
    fixtures: { orders: [], tickets: [] },
    steps: [{ kind: "ticket.created", payload: { ticket_id: "t1" }, virtual_now: "2026-12-13T10:00:00Z" }],
    expect: [{ tool: "chat_request_approval", match: {}, times: 0 }],
  };
  const storeDir = join(work, "checks-store", "copperleaf", "v1");
  const result = await examine({
    mold,
    tools,
    fixturesFormat: "orders: [{order_id, delivered_on, lines:[{line_id, price_paid, refunded}]}], tickets: [{ticket_id, order_id, body}]",
    examiner: scripted([{ cases: [validCase, { ...validCase, id: "Not Valid" }, { ...validCase, id: "other", rules: ["R99"] }, validCase] }]),
    storeDir,
  });
  assert.deepEqual(result.cases.map((c) => c.id), ["exactly-50"]);
  assert.equal(result.rejected.length, 3);
  assert.deepEqual(readdirSync(join(storeDir, "cases")), ["exactly-50.json"]);
});

test("checks from every examiner try are kept; a later try only fills the gaps (P70)", async () => {
  const w = await connectWorld(`http://localhost:${PORT}/mcp`, "f");
  const tools = await w.tools();
  await w.close();
  const mold = { ...goodMold, product_id: "copperleaf", version: 1, client_name: "Copperleaf Books", success: [], services: [], delivery_kinds: [], open_questions: [], changes: [] } as never;
  const check = (id: string, rule: string) => ({
    id, title: id, rules: [rule], money: false, fixtures: { orders: [], tickets: [] },
    steps: [{ kind: "ticket.created", payload: { note: id }, virtual_now: "2026-12-13T10:00:00Z" }],
    expect: [{ tool: "chat_request_approval", match: {}, times: 0 }],
  });
  const sample = (id: string) => ({ ...check(id, "R1"), id });
  // First try covers only R2 (1 of 3 rules); the second covers the rest.
  const result = await examine({
    mold, tools, fixturesFormat: "orders, tickets", storeDir: join(work, "checks-store", "merge", "v1"),
    examiner: scripted([
      { cases: [check("first-r2", "R2")], samples: [sample("s1")] },
      { cases: [check("second-r1", "R1"), check("second-r3", "R3"), check("first-r2", "R2")], samples: [] },
    ]),
  });
  assert.deepEqual(result.cases.map((c) => c.id).sort(), ["first-r2", "second-r1", "second-r3"]);
  assert.deepEqual(result.samples.map((c) => c.id), ["sample-s1"]);
  // The repeated id from the second try is refused, not counted twice.
  assert.ok(result.rejected.some((r) => (r.case as { id?: string }).id === "first-r2"));
});

test("the examiner tries again while a rule or a delivery kind has no check, and stops when a try closes nothing (D-7)", async () => {
  const w = await connectWorld(`http://localhost:${PORT}/mcp`, "f");
  const tools = await w.tools();
  await w.close();
  const kinds = [{ kind: "ticket.created", meaning: "a new ticket" }, { kind: "refund.settled", meaning: "a refund finished" }];
  const mold = { ...goodMold, product_id: "copperleaf", version: 1, client_name: "Copperleaf Books", success: [], services: [], delivery_kinds: kinds, open_questions: [], changes: [] } as never;
  const check = (id: string, rule: string, kind = "ticket.created", times = 0) => ({
    id, title: id, rules: [rule], money: false, fixtures: { orders: [], tickets: [] },
    steps: [{ kind, payload: { note: id }, virtual_now: "2026-12-13T10:00:00Z" }],
    expect: [{ tool: "chat_request_approval", match: {}, times }],
  });
  const recording = (replies: unknown[]) => {
    const prompts: string[] = [];
    let i = 0;
    const fn: ChatFn = async (messages) => {
      prompts.push(String(messages.at(-1)?.content ?? ""));
      return { text: JSON.stringify(replies[i++] ?? { cases: [], samples: [] }), usage };
    };
    return { fn, prompts };
  };
  // Try 1 covers R1 and R2 (with an approval) but not R3, and never sends refund.settled.
  const first = { cases: [check("r1", "R1"), check("r2-approval", "R2", "ticket.created", 1)], samples: [check("s1", "R1")] };

  const closing = recording([first, { cases: [check("r3-settled", "R3", "refund.settled")], samples: [] }, { cases: [], samples: [] }]);
  const done = await examine({ mold, tools, fixturesFormat: "orders, tickets", storeDir: join(work, "checks-store", "gaps", "v1"), examiner: closing.fn });
  assert.equal(closing.prompts.length, 2); // the second try closed every gap, so no third
  assert.match(closing.prompts[1], /no check at all: R3/);
  assert.match(closing.prompts[1], /no check sends these deliveries: refund\.settled/);
  assert.deepEqual(done.cases.map((c) => c.id).sort(), ["r1", "r2-approval", "r3-settled"]);

  const stuck = recording([first, { cases: [], samples: [] }, { cases: [check("late", "R3", "refund.settled")], samples: [] }]);
  await examine({ mold, tools, fixturesFormat: "orders, tickets", storeDir: join(work, "checks-store", "gaps", "v2"), examiner: stuck.fn });
  assert.equal(stuck.prompts.length, 2); // the second try closed nothing: no third try
});
