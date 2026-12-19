// Calls a Sim Hours world's tools (or the practice world's) over MCP, with a bearer token.
// The harness uses the factory token; a deployed app uses the app token (tutor's answer, 14 Dec).
// Tool argument schemas come from the world's tools/list, so nothing here is hard-coded.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export class WorldError extends Error {}

// A call that fails because the connection dropped (not an answer from the world) is tried again
// after 2, 5, 10 and 20 s (G79: practice run 6 failed on one "fetch failed" during discovery).
// Changing calls carry idempotency keys, and the harness's own calls (mark_build_complete,
// report_change_live) are idempotent per run, so a repeat is safe.
// P130: Sim Hours' busy answers of 19 Dec ("service_unavailable", "server is busy; retry shortly",
// "the relay failed; try again", and "MCP error 0" with no text) count as dropped connections too:
// the contract-check rehearsal failed at its first world call on one of them.
const NETWORK = /fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up|Request timed out|terminated|other side closed|\b(502|503|504)\b|service_unavailable|server is busy|retry shortly|try again|MCP error 0\b/i;
// How long a world call is tried again while Sim Hours does not answer (P133, G116): 2, 5, 10, 20 s,
// then 30 s four times, about 2.5 min of waiting in all. The 37 s used before was too short: on
// 19 Dec Sim Hours had slow stretches of "a few minutes" (its 14:20 EAT status update), and Larkspur
// run 3's order failed in discovery at "Request timed out".
export const WORLD_RETRY_PAUSES = [2_000, 5_000, 10_000, 20_000, 30_000, 30_000, 30_000, 30_000];
export async function withNetworkRetry<T>(work: () => Promise<T>, pauses = WORLD_RETRY_PAUSES): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await work();
    } catch (error) {
      const e = error as { message?: string; cause?: { code?: string } };
      if (error instanceof WorldError || i >= pauses.length || !NETWORK.test(`${e?.message ?? ""} ${e?.cause?.code ?? ""}`)) throw error;
      await new Promise((r) => setTimeout(r, pauses[i] + Math.floor(Math.random() * 1000))); // a little randomness (P128)
    }
  }
}

export type WorldClient = {
  // Calls a tool and returns its answer, parsed from JSON when it is JSON.
  call: (tool: string, args?: Record<string, unknown>) => Promise<unknown>;
  // The tools the world offers, with their input schemas.
  tools: () => Promise<{ name: string; description?: string; inputSchema: unknown }[]>;
  close: () => Promise<void>;
};

export async function connectWorld(mcpUrl: string, token: string): Promise<WorldClient> {
  // The first connection is tried again too (G105: 18 Dec, a Halden run's order failed at
  // "received: fetch failed" because only calls, not the connection itself, were retried).
  const client = await withNetworkRetry(async () => {
    const c = new Client({ name: "verified-delivery-harness", version: "0.1.0" });
    const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
      requestInit: { headers: { authorization: `Bearer ${token}` } },
    });
    await c.connect(transport);
    return c;
  });

  return {
    async call(tool, args = {}) {
      // P128: give up on one call after about 30 s and try again (Sim Hours' advice, 19 Dec 2026).
      const result = await withNetworkRetry(() => client.callTool({ name: tool, arguments: args }, undefined, { timeout: 30_000 }));
      const text = (result.content as { type: string; text?: string }[]).map((c) => c.text ?? "").join("");
      if (result.isError) throw new WorldError(`${tool}: ${text}`);
      if (result.structuredContent) return result.structuredContent;
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    },
    async tools() {
      return (await withNetworkRetry(() => client.listTools())).tools;
    },
    close: () => client.close(),
  };
}
