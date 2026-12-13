import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryBackend } from "../store.ts";
import { AI_TIMEOUT_MS, analyzePhoto, llmJson, provider } from "./index.ts";
import { DEFAULT_ANTHROPIC_MODEL } from "./provider.ts";

const photo = { mime: "image/jpeg", bytes: new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]) };

function geminiReply(body: unknown): Response {
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] });
}

function claudeReply(body: unknown): Response {
  return Response.json({
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: DEFAULT_ANTHROPIC_MODEL,
    content: [{ type: "text", text: JSON.stringify(body) }],
    stop_reason: "end_turn",
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1 },
  });
}

const LIVE = {
  issues: [
    {
      category: "pests",
      label: "Droppings",
      severity: "high",
      evidence: "Mouse droppings on the counter.",
      confidence: 0.9,
      label_en: "Droppings",
      evidence_en: "Mouse droppings on the counter.",
    },
  ],
  summary: "Mouse droppings are visible.",
};

describe("analyzePhoto", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_PROVIDER", "gemini");
    vi.stubEnv("GEMINI_API_KEY", "test-key");
    vi.stubEnv("MOCK_AI", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("analyze falls back to mock after 15s timeout", async () => {
    vi.useFakeTimers();
    // A provider that never answers (and ignores the abort signal).
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", fetchMock);

    let settled = false;
    const pending = analyzePhoto(photo, "en", { backend: memoryBackend() }).finally(() => (settled = true));

    await vi.advanceTimersByTimeAsync(AI_TIMEOUT_MS - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    const res = await pending;
    expect(AI_TIMEOUT_MS).toBe(15_000);
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(res.estimated).toBe(true);
    expect(res.issues.length).toBeGreaterThan(0);
    expect(res.issues[0].label_en).toBeTruthy();
  });

  it("returns the live analysis without the estimated flag", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => geminiReply(LIVE)));
    const res = await analyzePhoto(photo, "en", { backend: memoryBackend() });
    expect(res.estimated).toBeUndefined();
    expect(res.issues.map((i) => i.category)).toEqual(["pests"]);
  });

  it("serves the last real analysis of the same photo when the provider fails", async () => {
    const backend = memoryBackend();
    vi.stubGlobal("fetch", vi.fn(async () => geminiReply(LIVE)));
    await analyzePhoto(photo, "es", { backend });

    vi.stubGlobal("fetch", vi.fn(async () => new Response("quota", { status: 429 })));
    const res = await analyzePhoto(photo, "es", { backend });
    expect(res.estimated).toBeUndefined();
    expect(res.summary).toBe(LIVE.summary);
  });

  it("uses the Spanish mock without calling the provider in mock mode", async () => {
    vi.stubEnv("MOCK_AI", "1");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const res = await analyzePhoto(photo, "es-US");
    expect(fetchMock).not.toHaveBeenCalled();
    expect(res.estimated).toBe(true);
    expect(res.summary).toMatch(/moho/i);
  });
});

describe("Claude (the default provider)", () => {
  beforeEach(() => {
    vi.stubEnv("LLM_PROVIDER", "");
    vi.stubEnv("ANTHROPIC_API_KEY", "test-key");
    vi.stubEnv("ANTHROPIC_MODEL", "");
    vi.stubEnv("ANTHROPIC_QUALITY_MODEL", "");
    vi.stubEnv("ANTHROPIC_BASE_URL", "");
    vi.stubEnv("GEMINI_API_KEY", "other-key");
    vi.stubEnv("MOCK_AI", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("is picked over Gemini when both keys are set", () => {
    expect(provider()).toBe("anthropic");
  });

  it("analyzes a photo through the Messages API", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => claudeReply(LIVE));
    vi.stubGlobal("fetch", fetchMock);
    const res = await analyzePhoto(photo, "en", { backend: memoryBackend() });
    expect(res.estimated).toBeUndefined();
    expect(res.issues.map((i) => i.category)).toEqual(["pests"]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://api.anthropic.com/v1/messages");
    const body = JSON.parse(String(init!.body));
    expect(body.model).toBe(DEFAULT_ANTHROPIC_MODEL);
    expect(body.messages[0].content.map((b: { type: string }) => b.type)).toEqual(["text", "image"]);
    expect(body.output_config.format.schema.required).toEqual(["issues", "summary"]);
  });

  it("falls back to the estimated fixture after the 15 s timeout", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn(() => new Promise<Response>(() => {}));
    vi.stubGlobal("fetch", fetchMock);

    let settled = false;
    const pending = analyzePhoto(photo, "es", { backend: memoryBackend() }).finally(() => (settled = true));
    await vi.advanceTimersByTimeAsync(AI_TIMEOUT_MS - 1);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);

    const res = await pending;
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(res.estimated).toBe(true);
    expect(res.summary).toMatch(/moho/i);
  });

  it("translates with the stronger Claude model first, then the default model if it fails", async () => {
    const models: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
        const body = JSON.parse(String(init!.body));
        models.push(body.model);
        if (body.model === "claude-sonnet-5-5") {
          return Response.json({ type: "error", error: { type: "invalid_request_error", message: "no" } }, { status: 400 });
        }
        return claudeReply({ translations: ["hola"] });
      }),
    );
    const out = await llmJson("Translate", { type: "object" }, [], { quality: true });
    expect(out).toEqual({ translations: ["hola"] });
    expect(models).toEqual(["claude-sonnet-5-5", DEFAULT_ANTHROPIC_MODEL]);
  });
});
