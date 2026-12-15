// Calls a Sim Hours world's tools (or the practice world's) over MCP, with a bearer token.
// The harness uses the factory token; a deployed app uses the app token (tutor's answer, 14 Dec).
// Tool argument schemas come from the world's tools/list, so nothing here is hard-coded.

import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

export class WorldError extends Error {}

export type WorldClient = {
  // Calls a tool and returns its answer, parsed from JSON when it is JSON.
  call: (tool: string, args?: Record<string, unknown>) => Promise<unknown>;
  // The tools the world offers, with their input schemas.
  tools: () => Promise<{ name: string; description?: string; inputSchema: unknown }[]>;
  close: () => Promise<void>;
};

export async function connectWorld(mcpUrl: string, token: string): Promise<WorldClient> {
  const client = new Client({ name: "verified-delivery-harness", version: "0.1.0" });
  const transport = new StreamableHTTPClientTransport(new URL(mcpUrl), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);

  return {
    async call(tool, args = {}) {
      const result = await client.callTool({ name: tool, arguments: args });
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
      return (await client.listTools()).tools;
    },
    close: () => client.close(),
  };
}
