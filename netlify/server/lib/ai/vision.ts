// One vision call that returns JSON matching a schema. Claude (Anthropic API) by default; Gemini
// or OpenAI with LLM_PROVIDER=gemini|openai (see provider.ts). 15 s timeout for the whole call
// (one retry on 429/5xx inside it). Callers catch errors and fall back to fixtures (see precheck.ts).
//
// Default Claude model: see DEFAULT_ANTHROPIC_MODEL in provider.ts, picked by a 10-run measurement
// per photo (fixtures/demo/photos/CREDITS.md). Override with ANTHROPIC_MODEL.
import { anthropicJson } from "./anthropic.ts";
import { resolveProvider, type LlmProvider } from "./provider.ts";

export type VisionImage = { mime: string; base64: string };
export type VisionProvider = LlmProvider;
export type VisionOptions = {
  env?: Record<string, string | undefined>;
  fetch?: typeof fetch;
  timeoutMs?: number;
};

/** Mock mode or no key: the caller should use its fixture. */
export class VisionUnavailableError extends Error {
  constructor() {
    super("No AI key set (or MOCK_AI=1)");
  }
}

export const VISION_TIMEOUT_MS = 15_000;

/** Which provider to call, or null for mock mode (MOCK_AI=1 or no key). Same rule as the rest of the server. */
export function visionProvider(env: Record<string, string | undefined> = process.env): VisionProvider | null {
  return resolveProvider(env);
}

const trimSlash = (s: string) => s.replace(/\/+$/, "");

const RETRYABLE = new Set([429, 500, 502, 503, 504]);

/** POST JSON; on a busy or failing provider, waits briefly and tries once more. */
async function postJson(doFetch: typeof fetch, url: string, init: RequestInit): Promise<Response> {
  const res = await doFetch(url, init);
  if (!RETRYABLE.has(res.status)) return res;
  await new Promise((r) => setTimeout(r, 400));
  init.signal?.throwIfAborted();
  return doFetch(url, init);
}

export async function visionJson(
  prompt: string,
  schema: object,
  images: VisionImage[],
  opts: VisionOptions = {},
): Promise<unknown> {
  const env = opts.env ?? process.env;
  const doFetch = opts.fetch ?? fetch;
  const provider = visionProvider(env);
  if (!provider) throw new VisionUnavailableError();
  const timeoutMs = opts.timeoutMs ?? VISION_TIMEOUT_MS;
  const signal = AbortSignal.timeout(timeoutMs);

  if (provider === "anthropic") {
    return anthropicJson(prompt, schema, images, undefined, signal, { env, fetch: opts.fetch, timeoutMs });
  }

  if (provider === "gemini") {
    const base = trimSlash(env.GOOGLE_GEMINI_BASE_URL || "https://generativelanguage.googleapis.com");
    const model = env.GEMINI_MODEL || "gemini-3.5-flash-lite";
    const res = await postJson(doFetch, `${base}/v1beta/models/${model}:generateContent`, {
      method: "POST",
      signal,
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY ?? "" },
      body: JSON.stringify({
        contents: [
          {
            role: "user",
            parts: [{ text: prompt }, ...images.map((i) => ({ inline_data: { mime_type: i.mime, data: i.base64 } }))],
          },
        ],
        generationConfig: { responseMimeType: "application/json", responseJsonSchema: schema, temperature: 0 },
      }),
    });
    if (!res.ok) throw new Error(`Gemini returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const textOut = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
    return JSON.parse(textOut);
  }

  const base = trimSlash(env.OPENAI_BASE_URL || "https://api.openai.com/v1");
  const res = await postJson(doFetch, `${base}/chat/completions`, {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${env.OPENAI_API_KEY || env.NETLIFY_AI_GATEWAY_KEY}`,
    },
    body: JSON.stringify({
      model: env.OPENAI_MODEL || "gpt-4.1-mini",
      temperature: 0,
      response_format: { type: "json_schema", json_schema: { name: "result", strict: true, schema } },
      messages: [
        {
          role: "user",
          content: [
            { type: "text", text: prompt },
            ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.base64}` } })),
          ],
        },
      ],
    }),
  });
  if (!res.ok) throw new Error(`OpenAI returned ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return JSON.parse(data.choices?.[0]?.message?.content ?? "");
}
