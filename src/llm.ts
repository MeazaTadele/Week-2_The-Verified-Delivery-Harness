// Calls a chat model through an OpenAI-compatible API (Groq, OpenRouter, NVIDIA, Gemini's
// OpenAI endpoint, and Sim Hours' model service all offer one). Returns the text and the
// token usage the provider reported, for the ledger.
//
// Which model does which job is the stage table's decision (D7), not this file's.

import type { Usage } from "./ledger.ts";

export type ModelRef = {
  base_url: string; // e.g. https://api.groq.com/openai/v1
  api_key_env: string; // NAME of the environment variable holding the key (never the key itself)
  model: string;
  max_output_tokens?: number; // some providers stop early by default (Groq's 20b stopped at 2048)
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
      signal: AbortSignal.timeout(180_000),
    });
    const body = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number; prompt_tokens_details?: { cached_tokens?: number } };
      error?: { message?: string };
    };
    if (!response.ok) throw new Error(`${ref.model}: HTTP ${response.status} ${body.error?.message ?? ""}`);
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
  const end = text.lastIndexOf("}");
  if (start === -1 || end <= start) throw new Error("the model's reply holds no JSON object");
  return JSON.parse(text.slice(start, end + 1));
}
