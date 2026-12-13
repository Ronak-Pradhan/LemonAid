// Claude adapter (official Anthropic SDK, Messages API). Locally it uses ANTHROPIC_API_KEY; on Netlify
// the AI Gateway injects ANTHROPIC_API_KEY and ANTHROPIC_BASE_URL.
//
// JSON comes back through structured outputs (output_config.format with our JSON schema), so the
// answer is constrained to the schema; the parser still strips stray fences or prose to be safe.
// The prompt goes first, then the images as base64 image blocks, labelled "Image 1:", "Image 2:"
// when there are several. Measured (fixtures/demo/photos/CREDITS.md): with the images first,
// claude-haiku-5-5 judged a good repair photo wrong in 4 of 20 runs; prompt first, 0 of 40.
// Effort: medium for photo calls (low effort misjudged good repair photos), low for text-only
// calls (translations). ANTHROPIC_EFFORT overrides both.
import Anthropic from "@anthropic-ai/sdk";
import type { ImageInput } from "./types.ts";
import { DEFAULT_ANTHROPIC_MODEL } from "./provider.ts";

type Env = Record<string, string | undefined>;
type Effort = "low" | "medium" | "high";
type MediaType = "image/jpeg" | "image/png" | "image/gif" | "image/webp";

export type AnthropicOptions = {
  env?: Env;
  fetch?: typeof fetch;
  /** Per-attempt timeout for the SDK; the caller's signal caps the whole call. */
  timeoutMs?: number;
};

// Short JSON answers; the cap also covers the model's thinking.
const MAX_TOKENS = 4096;
const EFFORTS: Effort[] = ["low", "medium", "high"];

/** Claude accepts JPEG, PNG, GIF and WebP. Trust the bytes over the declared type. */
export function claudeMediaType(image: ImageInput): MediaType {
  const head = Buffer.from(image.base64.slice(0, 24), "base64");
  if (head[0] === 0xff && head[1] === 0xd8) return "image/jpeg";
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47) return "image/png";
  if (head[0] === 0x47 && head[1] === 0x49 && head[2] === 0x46) return "image/gif";
  if (head[0] === 0x52 && head[1] === 0x49 && head[8] === 0x57 && head[9] === 0x45) return "image/webp";
  const declared = image.mime.toLowerCase();
  if (declared === "image/jpg") return "image/jpeg";
  if (["image/jpeg", "image/png", "image/gif", "image/webp"].includes(declared)) return declared as MediaType;
  throw new Error(`Claude cannot read ${image.mime || "this image type"}`);
}

/** The Messages API request for one structured-JSON call (pure: no network; reads only `env`). */
export function anthropicRequest(
  prompt: string,
  schema: object,
  images: ImageInput[],
  model: string | undefined,
  env: Env = process.env,
): Anthropic.MessageCreateParamsNonStreaming {
  const content: Anthropic.ContentBlockParam[] = [{ type: "text", text: prompt }];
  images.forEach((image, i) => {
    if (images.length > 1) content.push({ type: "text", text: `Image ${i + 1}:` });
    content.push({ type: "image", source: { type: "base64", media_type: claudeMediaType(image), data: image.base64 } });
  });
  const effort = EFFORTS.find((e) => e === env.ANTHROPIC_EFFORT) ?? (images.length ? "medium" : "low");
  return {
    model: model || env.ANTHROPIC_MODEL || DEFAULT_ANTHROPIC_MODEL,
    max_tokens: MAX_TOKENS,
    messages: [{ role: "user", content }],
    output_config: { effort, format: { type: "json_schema", schema: schema as Record<string, unknown> } },
  };
}

/** JSON from a model reply: the whole text, or the outermost {...} if the model wrapped it. */
export function parseJsonText(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  try {
    return JSON.parse(t);
  } catch {
    const start = t.indexOf("{");
    const end = t.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(t.slice(start, end + 1));
    throw new Error(`Claude returned no JSON: ${t.slice(0, 200)}`);
  }
}

/** The JSON answer from a Messages API response; throws on refusals and cut-off answers. */
export function parseAnthropicMessage(message: Pick<Anthropic.Message, "content" | "stop_reason">): unknown {
  if (message.stop_reason === "refusal") throw new Error("Claude declined the request");
  if (message.stop_reason === "max_tokens") throw new Error("Claude's answer was cut off (max_tokens)");
  const text = message.content
    .filter((b): b is Anthropic.TextBlock => b.type === "text")
    .map((b) => b.text)
    .join("");
  return parseJsonText(text);
}

export async function anthropicJson(
  prompt: string,
  schema: object,
  images: ImageInput[],
  model: string | undefined,
  signal: AbortSignal,
  opts: AnthropicOptions = {},
): Promise<unknown> {
  const env = opts.env ?? process.env;
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  const client = new Anthropic({
    apiKey,
    baseURL: env.ANTHROPIC_BASE_URL || "https://api.anthropic.com",
    // One quick retry on 429/5xx/network errors, like the other adapters; the caller's 15 s budget still caps it.
    maxRetries: 1,
    timeout: opts.timeoutMs ?? 15_000,
    ...(opts.fetch ? { fetch: opts.fetch } : {}),
  });
  const message = await client.messages.create(anthropicRequest(prompt, schema, images, model, env), { signal });
  return parseAnthropicMessage(message);
}
