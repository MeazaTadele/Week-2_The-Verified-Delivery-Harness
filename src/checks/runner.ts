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

// World events that come as webhooks, not as deliveries (the contract page names these two).
export const WEBHOOK_KINDS = new Set(["approval.decided", "refund.settled"]);

export class CheckFailed extends Error {}

export async function runCase(c: CheckCase, appUrl: string, world: WorldAdapter, attempt: number): Promise<void> {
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
    const viaWebhook = WEBHOOK_KINDS.has(step.kind);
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
