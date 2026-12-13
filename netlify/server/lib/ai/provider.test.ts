import { describe, expect, it } from "vitest";
import { DEFAULT_ANTHROPIC_MODEL, providerModel, resolveProvider } from "./provider.ts";

describe("resolveProvider", () => {
  it("defaults to Claude whenever an Anthropic key is set", () => {
    expect(resolveProvider({ ANTHROPIC_API_KEY: "a" })).toBe("anthropic");
    expect(resolveProvider({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g", OPENAI_API_KEY: "o" })).toBe("anthropic");
  });

  it("falls back to Gemini, then OpenAI, when there is no Anthropic key", () => {
    expect(resolveProvider({ GEMINI_API_KEY: "g", OPENAI_API_KEY: "o" })).toBe("gemini");
    expect(resolveProvider({ OPENAI_API_KEY: "o" })).toBe("openai");
    expect(resolveProvider({ NETLIFY_AI_GATEWAY_KEY: "n" })).toBe("openai");
  });

  it("honors LLM_PROVIDER, and is mock (null) if that provider has no key", () => {
    expect(resolveProvider({ LLM_PROVIDER: "gemini", ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g" })).toBe("gemini");
    expect(resolveProvider({ LLM_PROVIDER: "openai", ANTHROPIC_API_KEY: "a", OPENAI_API_KEY: "o" })).toBe("openai");
    expect(resolveProvider({ LLM_PROVIDER: "Anthropic", ANTHROPIC_API_KEY: "a" })).toBe("anthropic");
    expect(resolveProvider({ LLM_PROVIDER: "anthropic", GEMINI_API_KEY: "g" })).toBeNull();
    expect(resolveProvider({ LLM_PROVIDER: "", ANTHROPIC_API_KEY: "a" })).toBe("anthropic");
  });

  it("is mock with MOCK_AI=1 or no key at all", () => {
    expect(resolveProvider({ ANTHROPIC_API_KEY: "a", MOCK_AI: "1" })).toBeNull();
    expect(resolveProvider({})).toBeNull();
  });
});

describe("providerModel", () => {
  it("reports the Claude default unless ANTHROPIC_MODEL overrides it", () => {
    expect(providerModel("anthropic", {})).toBe(DEFAULT_ANTHROPIC_MODEL);
    expect(providerModel("anthropic", { ANTHROPIC_MODEL: "claude-sonnet-5-5" })).toBe("claude-sonnet-5-5");
    expect(DEFAULT_ANTHROPIC_MODEL).toMatch(/^claude-/);
  });
});
