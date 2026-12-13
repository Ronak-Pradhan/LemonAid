import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { memoryBackend } from "../store.ts";
import { AI_TIMEOUT_MS, analyzePhoto } from "./index.ts";

const photo = { mime: "image/jpeg", bytes: new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]) };

function geminiReply(body: unknown): Response {
  return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify(body) }] } }] });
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
