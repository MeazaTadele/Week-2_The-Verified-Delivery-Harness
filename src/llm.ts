// Calls a chat model through an OpenAI-compatible API (Groq, OpenRouter, NVIDIA, Gemini's
// OpenAI endpoint, and Sim Hours' model service all offer one). Returns the text and the
// token usage the provider reported, for the ledger.
//
// Which model does which job is the stage table's decision (D7), not this file's.
import { appendFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

import type { Usage } from "./ledger.ts";

export type ModelRef = {
  base_url: string; // e.g. https://integrate.api.nvidia.com/v1
  api_key_env: string; // NAME of the environment variable holding the key (never the key itself)
  model: string;
  max_output_tokens?: number; // some providers stop early by default (Groq's 20b stopped at 2048)
  timeout_ms?: number; // default 180 s; the judge needs answers well inside a delivery's deadline
};

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };
export type ChatResult = { text: string; usage: Usage };

// Anything that can answer a chat: the real API below, or a scripted stand-in in tests.
export type ChatFn = (messages: ChatMessage[], options?: { json?: boolean }) => Promise<ChatResult>;

export function openAiCompatible(ref: ModelRef): ChatFn {
  return async (messages, options = {}) => {
    const key = process.env[ref.api_key_env];
    if (!key) throw new Error(`environment variable ${ref.api_key_env} is not set`);
    const response = await fetch(`${ref.base_url}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model: ref.model,
        messages,
        ...(ref.max_output_tokens ? { max_tokens: ref.max_output_tokens } : {}),
        ...(options.json ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: AbortSignal.timeout(ref.timeout_ms ?? 180_000),
    });
    const body = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
      error?: { message?: string };
    };
    if (!response.ok) throw new Error(`${ref.model}: HTTP ${response.status} ${redact(body.error?.message ?? "")}`);
    return {
      text: body.choices?.[0]?.message?.content ?? "",
      usage: {
        input_tokens: body.usage?.prompt_tokens ?? 0,
        output_tokens: body.usage?.completion_tokens ?? 0,
        cached_input_tokens: body.usage?.prompt_tokens_details?.cached_tokens ?? 0,
      },
    };
  };
}

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    input_tokens: a.input_tokens + b.input_tokens,
    output_tokens: a.output_tokens + b.output_tokens,
    cached_input_tokens: (a.cached_input_tokens ?? 0) + (b.cached_input_tokens ?? 0),
  };
}

// Models sometimes wrap JSON in ``` fences or add a sentence; take the outermost {...}.
export function parseJsonReply(text: string): unknown {
  const start = text.indexOf("{");
  if (start === -1) throw new Error("the model's reply holds no JSON object");
  // The first complete object: count braces outside strings, so text a model adds after its JSON
  // (seen in the eighth pipeline trial) does not break the reading (P47).
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return JSON.parse(text.slice(start, i + 1));
  }
  throw new Error("the model's reply holds no complete JSON object (it may have been cut off)");
}

// Gemini through Google's own endpoint (generateContent). The key comes from GEMINI_API_KEY and is
// sent as x-goog-api-key. Used for the Gemini chain (D17) because it works the same on the laptop
// and in the cloud session (where a proxy adds the key on this endpoint only).
export function geminiNative(model: string, maxOutputTokens = 8192, timeoutMs = 120_000): ChatFn {
  return async (messages, options = {}) => {
    const key = process.env.GEMINI_API_KEY;
    const system = messages.filter((m) => m.role === "system").map((m) => m.content).join("\n\n");
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(key && !key.startsWith("dummy") ? { "x-goog-api-key": key } : {}) },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: messages.filter((m) => m.role !== "system").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] })),
        generationConfig: { maxOutputTokens, temperature: 0, ...(options.json ? { responseMimeType: "application/json" } : {}) },
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: string }[] } }[];
      usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; cachedContentTokenCount?: number; thoughtsTokenCount?: number };
      error?: { message?: string };
    };
    if (!response.ok) throw new Error(`${model}: HTTP ${response.status} ${redact(body.error?.message ?? "")}`);
    return {
      text: (body.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? "").join(""),
      usage: {
        input_tokens: body.usageMetadata?.promptTokenCount ?? 0,
        output_tokens: (body.usageMetadata?.candidatesTokenCount ?? 0) + (body.usageMetadata?.thoughtsTokenCount ?? 0),
        cached_input_tokens: body.usageMetadata?.cachedContentTokenCount ?? 0,
      },
    };
  };
}

// The provider refused the key itself (wrong, revoked or badly pasted): 401 or 403 (P57).
export const KEY_REFUSED = /\b(401|403)\b|Unauthori[sz]ed|Forbidden|Authorization failed|invalid api key|API key not valid|PERMISSION_DENIED/i;

// Tries each model in turn; moves on when one is busy or out of quota (429/503), as in D17.
// Every move from one model to the next in a chain (a routing change): when, which list, from which
// model, to which, and why (the provider's error). The harness sets routingLog.file; the Final 3
// export (scripts/export-records.ts) reads it for RESULTS.md (G52).
export const routingLog: { file: string | null } = { file: null };
export function recordMove(list: string, from: string, to: string | null, reason: string): void {
  if (!routingLog.file) return;
  mkdirSync(dirname(routingLog.file), { recursive: true });
  appendFileSync(routingLog.file, JSON.stringify({ at: new Date().toISOString(), list, from, to, reason: redact(reason).slice(0, 300) }) + "\n");
}

export function chain(links: { name: string; chat: ChatFn }[], list = "chain"): ChatFn & { lastModel: () => string } {
  let last = "none";
  const refusedKey = new Set<string>();
  const fn = (async (messages, options) => {
    let lastError: unknown;
    for (const link of links) {
      if (refusedKey.has(link.name)) continue; // its key was refused earlier in this run (P57)
      try {
        const result = await link.chat(messages, options);
        last = link.name;
        return result;
      } catch (error) {
        lastError = error;
        const next = links.slice(links.indexOf(link) + 1).find((l) => !refusedKey.has(l.name))?.name ?? null;
        // A refused key (401/403) will not fix itself: skip this model for the rest of the run (P57).
        if (KEY_REFUSED.test(String((error as Error).message))) {
          refusedKey.add(link.name);
          recordMove(list, link.name, next, `key refused: ${String((error as Error).message)}`);
          continue;
        }
        if (!/\b(413|429|500|502|503|504)\b|Request too large|Failed to generate JSON|upstream|not valid JSON|Unexpected token|UNAVAILABLE|RESOURCE_EXHAUSTED|quota|overloaded|high demand|timeout|aborted/i.test(String((error as Error).message)) && !isNetworkError(error)) throw error;
        recordMove(list, link.name, next, String((error as Error).message));
      }
    }
    // Every model skipped (keys refused earlier in the run) leaves no error: throw a real one (G103).
    throw lastError ?? new Error(`${list}: no model left to try (every key was refused earlier in this run)`);
  }) as ChatFn & { lastModel: () => string };
  // When every model failed only because the network was down (G79: practice run 6 failed on one
  // "fetch failed"), the whole chain is tried again after a pause: 5, 15 and 30 s.
  const withRetry = (async (messages, options) => {
    for (const pause of [5_000, 15_000, 30_000, 0]) {
      try {
        return await fn(messages, options);
      } catch (error) {
        if (!isNetworkError(error) || pause === 0) throw error;
        recordMove(list, "all", "all", `network down, trying the chain again in ${pause / 1000} s: ${String((error as Error).message)}`);
        await new Promise((r) => setTimeout(r, pause));
      }
    }
    throw new Error("unreachable");
  }) as ChatFn & { lastModel: () => string };
  withRetry.lastModel = () => last;
  return withRetry;
}

// A failure of the connection itself, not an answer from the provider (G79).
export function isNetworkError(error: unknown): boolean {
  const e = error as { message?: string; cause?: { code?: string; message?: string } };
  return /fetch failed|ECONNRESET|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|EAI_AGAIN|socket hang up|network|terminated|other side closed/i.test(`${e?.message ?? ""} ${e?.cause?.code ?? ""} ${e?.cause?.message ?? ""}`);
}


// Provider error messages can name the account (for example Groq's "organization org_…").
// That is not a secret key, but it does not belong in records that get committed.
export function redact(text: string): string {
  return text.replace(/\borg_[A-Za-z0-9]+/g, "org_[removed]");
}
