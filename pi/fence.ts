// A Pi extension loaded into every build (decisions D12, D16). It keeps the coding agent inside
// the product's folder, in code, whatever the model asks for:
//   - read, edit and write may only touch files inside the folder Pi was started in;
//   - the template's own files (server.ts, world.ts, types.ts, package.json, AGENTS.md) may be read, not changed.
// The hidden checks live outside every product folder, so the agent cannot read them even by
// guessing their path. Blocked calls are refused with a reason the model sees.
//
// It also gives the agent one extra tool, world_read: it calls the world's READING tools on the
// practice copy (names with get, search, find, list or read), so the agent can see real data shapes
// before writing code. Any tool that could change something is refused, and so is any call that
// carries an idempotency_key. The practice copy's address and token come from the environment
// (WORLD_READ_URL, WORLD_READ_TOKEN); the agent has no shell, so it cannot read them.

import { realpathSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep, basename } from "node:path";
import type { ExtensionAPI } from "@earendil-works/pi-coding-agent";
import { World } from "../templates/app/world.ts";

const TEMPLATE_FILES = new Set(["server.ts", "world.ts", "types.ts", "package.json", "AGENTS.md"]);

// The real location of a path, following links; for a file that does not exist yet, its folder's.
function realLocation(path: string): string {
  try {
    return realpathSync(path);
  } catch {
    try {
      return resolve(realpathSync(dirname(path)), basename(path));
    } catch {
      return resolve(path);
    }
  }
}

const READING = /(^|_)(get|search|find|list|read)(_|$)/;
export const isReadingTool = (name: string) => READING.test(name) && !/(reset|send|post|reply|refund|credit|set|update|create|request|merge|skip|pause|cancel|swap|file|exchange|replacement|label|note)/.test(name);

export default function (pi: ExtensionAPI) {
  const root = realpathSync(process.cwd());
  const url = process.env.WORLD_READ_URL;
  const token = process.env.WORLD_READ_TOKEN;
  if (url && token) {
    const world = new World(url, token);
    pi.registerTool({
      name: "world_read",
      label: "World read",
      description:
        "Calls one of the world's reading tools (from WORLD_TOOLS.md, names with get, search, find, list or read) on the practice copy and returns its answer as JSON. " +
        "Use it to see the real shape of the data (field names, units) before writing code. Tools that change anything are refused.",
      promptSnippet: "Look at real data from the practice copy of the client's services",
      promptGuidelines: ["Use world_read to check the exact field names and units a tool returns before writing code that reads them."],
      parameters: {
        type: "object",
        properties: { tool: { type: "string", description: "a reading tool's name, e.g. helpdesk_get_ticket" }, args: { type: "object", description: "the tool's arguments" } },
        required: ["tool"],
      } as never,
      async execute(_id: string, params: { tool: string; args?: Record<string, unknown> }) {
        const args = params.args ?? {};
        if (!isReadingTool(params.tool) || "idempotency_key" in args) {
          return { content: [{ type: "text", text: `refused: ${params.tool} is not a reading tool` }], details: {}, isError: true };
        }
        try {
          const answer = await world.call(params.tool, args);
          return { content: [{ type: "text", text: JSON.stringify(answer, null, 2).slice(0, 20_000) }], details: {} };
        } catch (error) {
          return { content: [{ type: "text", text: `error: ${(error as Error).message.slice(0, 500)}` }], details: {}, isError: true };
        }
      },
    } as never);
  }
  pi.on("tool_call", async (event) => {
    const input = event.input as { path?: unknown };
    if (typeof input.path !== "string") {
      // Only the file tools are enabled; anything else without a path is refused too.
      if (!["read", "edit", "write", "world_read"].includes(event.toolName)) return { block: true, reason: `tool ${event.toolName} is not allowed in a build` };
      return;
    }
    const target = realLocation(isAbsolute(input.path) ? input.path : resolve(root, input.path));
    const rel = relative(root, target);
    if (rel.startsWith("..") || isAbsolute(rel)) {
      return { block: true, reason: `${input.path} is outside the product folder; only files in this folder may be used` };
    }
    if (event.toolName !== "read" && !rel.includes(sep) && TEMPLATE_FILES.has(rel)) {
      return { block: true, reason: `${rel} is a template file and must not be changed (see AGENTS.md)` };
    }
  });
}
