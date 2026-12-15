// THE PRODUCT'S OWN LOGIC. Written by the harness's coding agent from MOLD.md (see AGENTS.md).
// This placeholder answers every delivery "rejected" until the agent writes the real logic.
import type { Context, Delivery, Result } from "./types.ts";

export async function handle(delivery: Delivery, ctx: Context): Promise<Result> {
  ctx.log(`not built yet: ${delivery.kind}`);
  return { status: "rejected", summary: "This product has not been built yet." };
}
