// Runs one check case against a running app version and a practice world.
//
//   1. empty the practice world and put the case's fixtures in it;
//   2. send each step to the app (POST {app}/deliver), checking the answer's status if the case says;
//   3. read what the app did in the world, and compare it with the case's expectations.
//
// The world is reached through a WorldAdapter, so the same runner can work with our practice
// world now and the real Sim Hours practice copy later (that adapter is not written yet).

import type { CheckCase, WorldAction } from "./case.ts";
import { differences } from "./case.ts";

export type WorldAdapter = {
  reset: () => Promise<void>;
  seed: (fixtures: Record<string, unknown[]>) => Promise<void>;
  actions: () => Promise<WorldAction[]>;
};

// Our practice world (src/practice-world/world.ts), reached through its /admin endpoints.
export function practiceWorldAdapter(baseUrl: string): WorldAdapter {
  const post = (path: string, body?: unknown) =>
    fetch(`${baseUrl}${path}?copy=practice`, { method: "POST", body: JSON.stringify(body ?? {}) }).then((r) => {
      if (!r.ok) throw new Error(`${path} answered ${r.status}`);
    });
  return {
    reset: () => post("/admin/reset"),
    seed: (fixtures) => post("/admin/seed", fixtures),
    actions: () => fetch(`${baseUrl}/admin/actions?copy=practice`).then((r) => r.json() as Promise<WorldAction[]>),
  };
}

// World events that come as webhooks, not as deliveries. The contract page names these two; a new
// client's world can have others, so the gate also passes the mold's webhook kinds in
// CHECK_WEBHOOK_KINDS (P118: the Friday client is not Halden).
export const WEBHOOK_KINDS = new Set(["approval.decided", "refund.settled"]);
export const isWebhookKind = (kind: string) =>
  WEBHOOK_KINDS.has(kind) || (process.env.CHECK_WEBHOOK_KINDS ?? "").split(",").map((k) => k.trim()).includes(kind);

export class CheckFailed extends Error {}

// A repeated run of a check (money checks run twice) gets fresh ids, so the app sees new tickets
// and orders. Practice run 3 (16 Dec): the app remembered ticket t-108 from the first run, correctly
// refused to pay it again (rule R5), and so failed the second run of nearly every money check (P72).
// Every string that a delivery gives under a key ending in "_id" is renamed with a suffix, everywhere
// in the check (world data, deliveries and expected calls), so the situation is otherwise the same.
export function withFreshIds(c: CheckCase, suffix: string): CheckCase {
  const ids = new Set<string>();
  for (const step of c.steps) {
    for (const [key, value] of Object.entries(step.payload ?? {})) if (key.endsWith("_id") && typeof value === "string" && value) ids.add(value);
  }
  for (const r of ((c.fixtures as { responses?: { result?: unknown }[] }).responses ?? [])) {
    const result = r.result as Record<string, unknown> | undefined;
    if (result && typeof result === "object") for (const [key, value] of Object.entries(result)) if (key.endsWith("_id") && typeof value === "string" && value) ids.add(value);
  }
  const rename = (v: unknown): unknown =>
    typeof v === "string" ? (ids.has(v) ? `${v}-${suffix}` : v)
      : Array.isArray(v) ? v.map(rename)
        : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, rename(x)]))
          : v;
  return { ...c, fixtures: rename(c.fixtures) as CheckCase["fixtures"], steps: rename(c.steps) as CheckCase["steps"], expect: rename(c.expect) as CheckCase["expect"] };
}

export async function runCase(original: CheckCase, appUrl: string, world: WorldAdapter, attempt: number): Promise<void> {
  const c = attempt > 1 ? withFreshIds(original, `r${attempt}`) : original;
  await world.reset();
  await world.seed(c.fixtures);

  for (const [i, step] of c.steps.entries()) {
    const delivery = {
      product_id: "under-test",
      request_id: `${c.id}-try${attempt}-step${i + 1}`,
      kind: step.kind,
      virtual_now: step.virtual_now,
      payload: step.payload,
    };
    // An event from the world (approval.decided, refund.settled) reaches the live app on its
    // /webhook route in Sim Hours, so a check sends it the same way (P62).
    const viaWebhook = isWebhookKind(step.kind);
    const response = await fetch(`${appUrl}${viaWebhook ? "/webhook" : "/deliver"}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        viaWebhook
          ? { webhook_id: delivery.request_id, type: step.kind, timestamp: step.virtual_now, data: step.payload }
          : delivery,
      ),
      signal: AbortSignal.timeout(60_000),
    });
    const answer = (await response.json().catch(() => ({}))) as { status?: string; summary?: string };
    if (step.expect_status && answer.status !== step.expect_status) {
      throw new CheckFailed(`step ${i + 1} (${step.kind}): expected status ${step.expect_status}, got ${answer.status} (${answer.summary ?? ""})`);
    }
  }

  const problems = differences(c, await world.actions());
  if (problems.length) throw new CheckFailed(problems.join("; "));
}

// Used by the generated test files: settings come from environment variables the gate sets.
export async function runCaseFromEnv(c: CheckCase, attempt: number): Promise<void> {
  const appUrl = process.env.CHECK_APP_URL;
  const worldUrl = process.env.CHECK_WORLD_URL;
  if (!appUrl || !worldUrl) throw new Error("CHECK_APP_URL and CHECK_WORLD_URL must be set");
  await runCase(c, appUrl, practiceWorldAdapter(worldUrl), attempt);
}
