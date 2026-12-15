// Calls the front door the way Sim Hours will: MCP over Streamable HTTP, every request
// signed with Standard Webhooks. Used to test the front door locally and through the tunnel.
//
// The signing is done by the official "standardwebhooks" library, not by our own code,
// so a successful call also shows that our checker agrees with the standard.
//
// Usage:
//   SIMHOURS_WEBHOOK_SECRET=whsec_... node scripts/call.ts <front door url> <tool> ['<json arguments>']
// Example:
//   node scripts/call.ts http://localhost:8787/mcp describe

import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { Webhook } from "standardwebhooks";

// A fetch that adds the three signature headers to every request it sends.
export function signingFetch(secret: string): typeof fetch {
  const signer = new Webhook(secret);
  return async (input, init = {}) => {
    const body = typeof init.body === "string" ? init.body : "";
    const id = `msg_${randomUUID()}`;
    const sentAt = new Date();
    const headers = new Headers(init.headers);
    headers.set("webhook-id", id);
    headers.set("webhook-timestamp", String(Math.floor(sentAt.getTime() / 1000)));
    headers.set("webhook-signature", signer.sign(id, sentAt, body));
    return fetch(input, { ...init, headers });
  };
}

export async function callTool(url: string, secret: string, tool: string, args: Record<string, unknown> = {}) {
  const client = new Client({ name: "front-door-test-caller", version: "0.1.0" });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { fetch: signingFetch(secret) }));
  try {
    return await client.callTool({ name: tool, arguments: args });
  } finally {
    await client.close();
  }
}

// pathToFileURL makes this work on Windows too (C:\... becomes file:///C:/...).
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [url, tool, json] = process.argv.slice(2);
  const secret = process.env.SIMHOURS_WEBHOOK_SECRET;
  if (!url || !tool || !secret) {
    console.error("Usage: SIMHOURS_WEBHOOK_SECRET=whsec_... node scripts/call.ts <url> <tool> ['<json>']");
    process.exit(1);
  }
  const result = await callTool(url, secret, tool, json ? JSON.parse(json) : {});
  console.log(JSON.stringify(result.structuredContent ?? result.content, null, 2));
}
