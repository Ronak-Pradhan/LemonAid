// OpenAI adapter (REST, no SDK). Locally it uses OPENAI_API_KEY; on Netlify the AI Gateway
// injects OPENAI_API_KEY and OPENAI_BASE_URL.
import type { ImageInput } from "./types.ts";

const DEFAULT_BASE = "https://api.openai.com";

/** Accepts a base URL with or without the trailing /v1 (SDKs and the REST docs differ). */
function apiRoot(): string {
  return (process.env.OPENAI_BASE_URL || DEFAULT_BASE).replace(/\/+$/, "").replace(/\/v1$/, "");
}

export async function openaiJson(
  prompt: string,
  schema: object,
  images: ImageInput[],
  model: string | undefined,
  signal: AbortSignal,
): Promise<unknown> {
  const key = process.env.OPENAI_API_KEY;
  if (!key) throw new Error("OPENAI_API_KEY is not set");
  const content: unknown[] = [{ type: "text", text: prompt }];
  for (const image of images) {
    content.push({ type: "image_url", image_url: { url: `data:${image.mime};base64,${image.base64}` } });
  }

  const res = await fetch(`${apiRoot()}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model: model || process.env.OPENAI_MODEL || "gpt-4o-mini",
      messages: [{ role: "user", content }],
      response_format: { type: "json_schema", json_schema: { name: "result", strict: true, schema } },
    }),
    signal,
  });
  if (!res.ok) throw new Error(`OpenAI ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
  return JSON.parse(data.choices?.[0]?.message?.content ?? "{}");
}
