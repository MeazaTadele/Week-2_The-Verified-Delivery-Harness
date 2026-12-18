// Real answers from the client's world for the examiner (P108, G92).
//
// Why: on the graded Halden run the examiner never saw the client's policy, so every check
// answered policy_read with {} (an empty policy). With no policy, the mold's rules contradict each
// other (R4 and R13 say escalate, R11 says ask, D1 says ask for approval), and two checks with the
// same data expected different things. The app could not pass them.
//
// What it does: calls the world's READING tools that need no input (for example policy_list), then,
// for each id those answers name (for example page_id), the reading tools that take exactly that id
// (for example policy_read). Only reading tools are called (no idempotency_key in their inputs), so
// nothing in the world changes. Answers are cut to a size the examiner can read. Any error is skipped:
// samples help the examiner, they never stop an order.

import { isChangingTool, type PublishedTool } from "./stand-in-world.ts";
import { withFlatCopy, withoutEnvelope } from "../templates/app/world.ts";

export type WorldSample = { tool: string; args: Record<string, unknown>; answer: unknown };
type Tool = { name: string; inputSchema: unknown };
type Caller = { call: (tool: string, args?: Record<string, unknown>) => Promise<unknown> };

const MAX_TEXT = 15_000; // characters per answer
const MAX_CALLS = 12;
const IDS_PER_KEY = 3;

const required = (t: Tool) => ((t.inputSchema as { required?: string[] })?.required ?? []);

// Every value of a key "id" or ending in "_id" anywhere in an answer, in order, without repeats.
export function idsIn(answer: unknown): Map<string, string[]> {
  const found = new Map<string, string[]>();
  const walk = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(walk);
    if (v && typeof v === "object") {
      for (const [k, x] of Object.entries(v)) {
        if ((k === "id" || k.endsWith("_id")) && (typeof x === "string" || typeof x === "number")) {
          const list = found.get(k) ?? [];
          if (!list.includes(String(x))) list.push(String(x));
          found.set(k, list);
        } else walk(x);
      }
    }
  };
  walk(answer);
  return found;
}

function shorten(answer: unknown): unknown {
  const text = JSON.stringify(answer);
  return text.length <= MAX_TEXT ? answer : `${text.slice(0, MAX_TEXT)}… (cut)`;
}

export async function readWorldSamples(world: Caller, tools: Tool[], log: (m: string) => void = () => {}): Promise<WorldSample[]> {
  const reading = tools.filter((t) => !isChangingTool(t as PublishedTool));
  const samples: WorldSample[] = [];
  const call = async (tool: string, args: Record<string, unknown>) => {
    if (samples.length >= MAX_CALLS) return null;
    try {
      // The same unwrapping the app's own world client does (G106), so the builder sees the shape the app gets.
      const answer = withFlatCopy(withoutEnvelope(tool, await world.call(tool, args)));
      samples.push({ tool, args, answer: shorten(answer) });
      return answer;
    } catch (error) {
      log(`examiner: could not read ${tool} for the examiner (${(error as Error).message.slice(0, 120)}); skipped`);
      return null;
    }
  };
  // 1. Tools with no required input, but only "list" tools: a search with no query can return a lot.
  for (const t of reading.filter((t) => required(t).length === 0 && /list/.test(t.name))) {
    const answer = await call(t.name, {});
    if (answer == null) continue;
    // 2. The tools that take exactly one id named in that answer (page_id -> policy_read). A plain
    //    "id" (graded Halden attempt 2: policy_list's pages carry "id", not "page_id", so no page
    //    was read and the checks faked the policy again) goes to a reading tool of the same family
    //    (policy_list -> policy_*) whose one required input ends in "_id".
    const family = t.name.split("_")[0];
    for (const [key, values] of idsIn(answer)) {
      const targets = reading.filter((r) => r.name !== t.name && required(r).length === 1 &&
        (required(r)[0] === key || (key === "id" && required(r)[0].endsWith("_id") && r.name.split("_")[0] === family)));
      for (const next of targets) {
        for (const value of values.slice(0, IDS_PER_KEY)) await call(next.name, { [required(next)[0]]: value });
      }
    }
  }
  return samples;
}

// Is a fixture's answer empty ({}, [], "", null)? Used to refuse a check that fakes a tool as empty
// when the real world answers it with content.
export function isEmptyAnswer(v: unknown): boolean {
  if (v == null || v === "") return true;
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object") return Object.keys(v).length === 0;
  return false;
}

// The tools whose real answer had content: a check may not answer them with an empty result.
export function toolsWithContent(samples: WorldSample[]): Set<string> {
  return new Set(samples.filter((s) => !isEmptyAnswer(s.answer)).map((s) => s.tool));
}
