// What a check looks like as data (decision D10). The examiner writes these; people can read them.
//
// A check case says:
//   fixtures  the world as it is before the case (orders, tickets, ...)
//   steps     the deliveries sent to the app, in order (a ticket, then perhaps an approval)
//   expect    what the app must have done in the world afterwards: which tools it called,
//             with which arguments, how many times. times: 0 means "must not happen".
//
// Example (made-up practice client):
//   { "id": "damaged-small-refund", "title": "Damaged book, $12.99, day 3: refund at once",
//     "rules": ["P1"], "money": true,
//     "fixtures": { "orders": [...], "tickets": [...] },
//     "steps": [{ "kind": "ticket.created", "payload": { "ticket_id": "t1" },
//                 "virtual_now": "2026-12-13T10:00:00Z", "expect_status": "handled" }],
//     "expect": [{ "tool": "payments_refund", "match": { "amount": 12.99 }, "times": 1 }] }

import { z } from "zod";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export const Step = z.object({
  kind: z.string(),
  payload: z.record(z.string(), z.unknown()),
  virtual_now: z.string(),
  expect_status: z.enum(["handled", "deferred", "rejected"]).optional(),
});

export const Expectation = z.object({
  tool: z.string(),
  // Each key must match the argument of the same name. A value can be:
  //   a number or string or boolean -> equal (numbers to the cent)
  //   { "contains": "R1" }          -> the argument text contains it (any letter case)
  match: z.record(z.string(), z.unknown()).default({}),
  times: z.number().int().min(0),
});

export const CheckCase = z.object({
  id: z.string().regex(/^[a-z0-9][a-z0-9-]*$/, "lower case letters, digits and hyphens"),
  title: z.string(),
  rules: z.array(z.string()).min(1), // the mold rules this case covers
  money: z.boolean(), // true if money moves: run several times (pass^k)
  fixtures: z.record(z.string(), z.array(z.unknown())).default({}),
  steps: z.array(Step).min(1),
  expect: z.array(Expectation).min(1),
});

export type CheckCase = z.infer<typeof CheckCase>;
export type Expectation = z.infer<typeof Expectation>;
export type WorldAction = { tool: string; args: Record<string, unknown>; read?: boolean };

// Reads every *.json case in a folder; refuses the whole set if one case is malformed.
export function loadCases(dir: string): CheckCase[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort()
    .map((f) => {
      const parsed = CheckCase.safeParse(JSON.parse(readFileSync(join(dir, f), "utf8")));
      if (!parsed.success) throw new Error(`${f}: ${parsed.error.message}`);
      return parsed.data;
    });
}

export function valueMatches(expected: unknown, actual: unknown): boolean {
  if (typeof expected === "number") return typeof actual === "number" && Math.abs(expected - actual) < 0.005;
  if (expected && typeof expected === "object" && "contains" in expected) {
    return typeof actual === "string" && actual.toLowerCase().includes(String(expected.contains).toLowerCase());
  }
  return JSON.stringify(expected) === JSON.stringify(actual);
}

// How many of the actions match this expectation.
export function countMatches(expectation: Expectation, actions: WorldAction[]): number {
  return actions.filter(
    (a) => a.tool === expectation.tool && Object.entries(expectation.match).every(([k, v]) => valueMatches(v, a.args[k])),
  ).length;
}

// Every way the actions differ from what the case expects, in plain words. Empty = passed.
// A reading call (marked read: true by the stand-in world) may happen more than once without harm:
// an app can read the order again before paying. So "read it 1 time" means "read it at least once";
// "read it 0 times" still means never. Changing calls are counted exactly (C11, cause A).
export function differences(c: CheckCase, actions: WorldAction[]): string[] {
  const isRead = (tool: string) => actions.some((a) => a.tool === tool && a.read);
  return c.expect
    .map((e) => ({ e, n: countMatches(e, actions) }))
    .filter(({ e, n }) => (isRead(e.tool) && e.times >= 1 ? n < 1 : n !== e.times))
    .map(({ e, n }) => `expected ${e.tool} ${JSON.stringify(e.match)} ${e.times} time(s), saw ${n}`);
}
