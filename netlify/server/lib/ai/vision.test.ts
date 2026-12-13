import { describe, expect, it, vi } from "vitest";
import { VisionUnavailableError, visionJson, visionProvider } from "./vision.ts";

const schema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false };
const image = { mime: "image/jpeg", base64: "AAAA" };

function jsonResponse(body: unknown) {
  return new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
}

describe("visionJson", () => {
  it("picks the provider from env, and none in mock mode", () => {
    expect(visionProvider({ ANTHROPIC_API_KEY: "a", GEMINI_API_KEY: "g" })).toBe("anthropic");
    expect(visionProvider({ GEMINI_API_KEY: "g" })).toBe("gemini");
    expect(visionProvider({ GEMINI_API_KEY: "g", LLM_PROVIDER: "openai", OPENAI_API_KEY: "o" })).toBe("openai");
    expect(visionProvider({ OPENAI_API_KEY: "o" })).toBe("openai");
    expect(visionProvider({ GEMINI_API_KEY: "g", MOCK_AI: "1" })).toBeNull();
    expect(visionProvider({})).toBeNull();
  });

  it("throws VisionUnavailableError without a key", async () => {
    await expect(visionJson("p", schema, [image], { env: {} })).rejects.toBeInstanceOf(VisionUnavailableError);
  });

  it("calls Claude by default, with base64 image blocks and a JSON schema output format", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      jsonResponse({
        id: "msg_test",
        type: "message",
        role: "assistant",
        model: "claude-haiku-5-5",
        content: [{ type: "text", text: '{"ok":true}' }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
    );
    const out = await visionJson("Compare", schema, [image, image], {
      env: { ANTHROPIC_API_KEY: "key", GEMINI_API_KEY: "g" },
      fetch: fetchMock as unknown as typeof fetch,
    });
    expect(out).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://api.anthropic.com/v1/messages");
    expect(new Headers(init!.headers).get("authorization")).toBe("Bearer key");
    const body = JSON.parse(String(init!.body));
    expect(body.output_config.format).toEqual({ type: "json_schema", schema });
    expect(body.messages[0].content.map((b: { type: string }) => b.type)).toEqual(["text", "text", "image", "text", "image"]);
  });

  it("calls Gemini with the images and a JSON schema, and parses the answer", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      jsonResponse({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] }),
    );
    const out = await visionJson("Compare", schema, [image], {
      env: { GEMINI_API_KEY: "key", GOOGLE_GEMINI_BASE_URL: "https://gw.example/gemini/" },
      fetch: fetchMock as unknown as typeof fetch,
    });
    expect(out).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://gw.example/gemini/v1beta/models/gemini-3.5-flash-lite:generateContent");
    expect((init!.headers as Record<string, string>)["x-goog-api-key"]).toBe("key");
    const body = JSON.parse(String(init!.body));
    expect(body.contents[0].parts).toEqual([{ text: "Compare" }, { inline_data: { mime_type: "image/jpeg", data: "AAAA" } }]);
    expect(body.generationConfig.responseMimeType).toBe("application/json");
  });

  it("calls OpenAI with a strict json_schema when LLM_PROVIDER=openai", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      jsonResponse({ choices: [{ message: { content: '{"ok":false}' } }] }),
    );
    const out = await visionJson("Compare", schema, [image], {
      env: { LLM_PROVIDER: "openai", OPENAI_API_KEY: "key" },
      fetch: fetchMock as unknown as typeof fetch,
    });
    expect(out).toEqual({ ok: false });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://api.openai.com/v1/chat/completions");
    const body = JSON.parse(String(init!.body));
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.messages[0].content[1].image_url.url).toBe("data:image/jpeg;base64,AAAA");
  });

  it("retries once when the model is busy, then surfaces the error", async () => {
    const busy = vi.fn(async () => new Response("busy", { status: 503 }));
    await expect(
      visionJson("p", schema, [image], { env: { GEMINI_API_KEY: "k" }, fetch: busy as unknown as typeof fetch }),
    ).rejects.toThrow(/503/);
    expect(busy).toHaveBeenCalledTimes(2);

    const ok = jsonResponse({ candidates: [{ content: { parts: [{ text: '{"ok":true}' }] } }] });
    const flaky = vi.fn().mockResolvedValueOnce(new Response("busy", { status: 503 })).mockResolvedValueOnce(ok);
    const out = await visionJson("p", schema, [image], {
      env: { GEMINI_API_KEY: "k" },
      fetch: flaky as unknown as typeof fetch,
    });
    expect(out).toEqual({ ok: true });

    const bad = vi.fn(async () => new Response("bad", { status: 400 }));
    await expect(
      visionJson("p", schema, [image], { env: { GEMINI_API_KEY: "k" }, fetch: bad as unknown as typeof fetch }),
    ).rejects.toThrow(/400/);
    expect(bad).toHaveBeenCalledTimes(1);
  });
});
