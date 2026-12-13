// Which model provider the server calls. Claude (Anthropic API) is the model of record.
//
//   LLM_PROVIDER=anthropic | gemini | openai   explicit choice (mock mode if that provider has no key)
//   unset                                      the first provider with a key: Anthropic, then Gemini, then OpenAI
//   MOCK_AI=1 or no key at all                 null: callers use their fixtures
//
// On Netlify the AI Gateway injects ANTHROPIC_API_KEY and ANTHROPIC_BASE_URL (and the other
// providers' keys), so the deployed site runs on Claude with no key in the repo or site settings.

export type LlmProvider = "anthropic" | "gemini" | "openai";

type Env = Record<string, string | undefined>;

/** Default Claude model, picked by measurement (fixtures/demo/photos/CREDITS.md). Override with ANTHROPIC_MODEL. */
export const DEFAULT_ANTHROPIC_MODEL = "claude-haiku-5-5";

function hasKey(p: LlmProvider, env: Env): boolean {
  if (p === "anthropic") return Boolean(env.ANTHROPIC_API_KEY);
  if (p === "gemini") return Boolean(env.GEMINI_API_KEY);
  return Boolean(env.OPENAI_API_KEY || env.NETLIFY_AI_GATEWAY_KEY);
}

const ORDER: LlmProvider[] = ["anthropic", "gemini", "openai"];

export function resolveProvider(env: Env = process.env): LlmProvider | null {
  if (env.MOCK_AI === "1") return null;
  const chosen = (env.LLM_PROVIDER || "").trim().toLowerCase();
  if ((ORDER as string[]).includes(chosen)) return hasKey(chosen as LlmProvider, env) ? (chosen as LlmProvider) : null;
  return ORDER.find((p) => hasKey(p, env)) ?? null;
}

/** The default model each provider runs (what /api/health reports). */
export function providerModel(p: LlmProvider, env: Env = process.env): string {
  if (p === "anthropic") return env.ANTHROPIC_MODEL || DEFAULT_ANTHROPIC_MODEL;
  if (p === "gemini") return env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  return env.OPENAI_MODEL || "gpt-4.1-mini";
}
