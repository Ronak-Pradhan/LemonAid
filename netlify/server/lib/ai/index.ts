// One switch for the whole server: LLM_PROVIDER=gemini (default) | openai.
// Every model call times out after AI_TIMEOUT_MS. Photo analysis then falls back to the last real
// analysis of the same photo, and finally to the fixture marked `estimated: true`.
import type { AnalyzeResponse } from "../../../../shared/contract.ts";
import { fixture, isMock } from "../mock.ts";
import type { Backend } from "../store.ts";
import { analysisCache, cacheKey } from "./cache.ts";
import { geminiJson } from "./gemini.ts";
import { openaiJson } from "./openai.ts";
import { ANALYZE_SCHEMA, analyzePrompt, sanitizeAnalysis } from "./prompt.ts";
import type { ImageInput } from "./types.ts";

export type { ImageInput } from "./types.ts";

export const AI_TIMEOUT_MS = 15_000;

export function provider(): "gemini" | "openai" {
  return process.env.LLM_PROVIDER === "openai" ? "openai" : "gemini";
}

/** Runs `run` with an abort signal; rejects after `ms` even if the callee ignores the signal. */
export async function withTimeout<T>(run: (signal: AbortSignal) => Promise<T>, ms = AI_TIMEOUT_MS): Promise<T> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const err = new Error(`AI call timed out after ${ms} ms`);
      controller.abort(err);
      reject(err);
    }, ms);
  });
  try {
    return await Promise.race([run(controller.signal), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

function call(prompt: string, schema: object, images: ImageInput[], model: string | undefined): Promise<unknown> {
  const adapter = provider() === "openai" ? openaiJson : geminiJson;
  return withTimeout((signal) => adapter(prompt, schema, images, model, signal));
}

/**
 * Structured JSON from the configured provider (each call times out after 15 s and throws).
 * `quality` tries the stronger model first (legal translations) and falls back to the default model.
 * Pass several images to compare them (e.g. before and after photos).
 */
export async function llmJson(
  prompt: string,
  schema: object,
  images: ImageInput[] = [],
  opts: { quality?: boolean } = {},
): Promise<unknown> {
  const strong =
    provider() === "openai" ? process.env.OPENAI_QUALITY_MODEL : process.env.GEMINI_QUALITY_MODEL || "gemini-3.5-flash";
  if (!opts.quality || !strong) return call(prompt, schema, images, undefined);
  try {
    return await call(prompt, schema, images, strong);
  } catch (err) {
    console.warn("[llm] quality model failed, using the default model:", String(err).slice(0, 160));
    return call(prompt, schema, images, undefined);
  }
}

/** Live analysis only; throws on any provider failure. */
export async function analyzeImage(image: ImageInput, lang: string): Promise<AnalyzeResponse> {
  return sanitizeAnalysis(await llmJson(analyzePrompt(lang), ANALYZE_SCHEMA, [image]));
}

/** The fixture analysis for the tenant's language (English if there is none), marked estimated. */
export function mockAnalysis(lang: string): AnalyzeResponse {
  const base = (lang || "en").toLowerCase().split("-")[0];
  let data: AnalyzeResponse;
  try {
    data = fixture<AnalyzeResponse>(`ai/analyze.${base}.json`);
  } catch {
    data = fixture<AnalyzeResponse>("ai/analyze.json");
  }
  return { ...data, estimated: true };
}

/**
 * Photo -> housing issues, never throws for provider problems. Order: live model (15 s), the last
 * real analysis of the same photo (when a backend is given), then the estimated fixture.
 */
export async function analyzePhoto(
  photo: { mime: string; bytes: Uint8Array },
  lang: string,
  opts: { backend?: Backend } = {},
): Promise<AnalyzeResponse> {
  if (isMock("ai")) return mockAnalysis(lang);
  const cache = opts.backend ? analysisCache(opts.backend) : undefined;
  const key = cacheKey(photo.bytes, lang);
  try {
    const result = await analyzeImage({ mime: photo.mime, base64: Buffer.from(photo.bytes).toString("base64") }, lang);
    await cache?.set(key, result);
    return result;
  } catch (err) {
    console.warn("[analyze-photo] live call failed, using a fallback:", String(err).slice(0, 200));
    return (await cache?.get(key)) ?? mockAnalysis(lang);
  }
}
