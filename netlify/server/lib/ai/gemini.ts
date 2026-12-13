// Google Gemini adapter (REST, no SDK). Locally it uses GEMINI_API_KEY; on Netlify the AI Gateway
// injects GEMINI_API_KEY and GOOGLE_GEMINI_BASE_URL.
import type { ImageInput } from "./types.ts";

const DEFAULT_BASE = "https://generativelanguage.googleapis.com";

type JsonSchema = { [k: string]: unknown };

/** Gemini's responseSchema is an OpenAPI subset: it rejects additionalProperties. */
function toGeminiSchema(schema: JsonSchema): JsonSchema {
  const out: JsonSchema = {};
  for (const [k, v] of Object.entries(schema)) {
    if (k === "additionalProperties") continue;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      out[k] =
        k === "properties"
          ? Object.fromEntries(Object.entries(v as JsonSchema).map(([pk, pv]) => [pk, toGeminiSchema(pv as JsonSchema)]))
          : toGeminiSchema(v as JsonSchema);
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function geminiJson(
  prompt: string,
  schema: object,
  images: ImageInput[],
  model: string | undefined,
  signal: AbortSignal,
): Promise<unknown> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("GEMINI_API_KEY is not set");
  const base = (process.env.GOOGLE_GEMINI_BASE_URL || DEFAULT_BASE).replace(/\/+$/, "");
  const name = model || process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const parts: unknown[] = [{ text: prompt }];
  for (const image of images) parts.push({ inline_data: { mime_type: image.mime, data: image.base64 } });

  const res = await fetch(`${base}/v1beta/models/${name}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ role: "user", parts }],
      generationConfig: {
        temperature: 0.2,
        responseMimeType: "application/json",
        responseSchema: toGeminiSchema(schema as JsonSchema),
      },
    }),
    signal,
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
  const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  return JSON.parse(text);
}
