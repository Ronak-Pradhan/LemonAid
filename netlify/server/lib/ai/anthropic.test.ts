import { describe, expect, it, vi } from "vitest";
import { anthropicJson, anthropicRequest, claudeMediaType, parseAnthropicMessage, parseJsonText } from "./anthropic.ts";
import { DEFAULT_ANTHROPIC_MODEL } from "./provider.ts";

const schema = { type: "object", properties: { ok: { type: "boolean" } }, required: ["ok"], additionalProperties: false };
// First bytes of real files, base64.
const JPEG = { mime: "image/jpeg", base64: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString("base64") };
const PNG = { mime: "application/octet-stream", base64: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).toString("base64") };

function message(content: unknown[], stop_reason = "end_turn") {
  return {
    id: "msg_test",
    type: "message",
    role: "assistant",
    model: DEFAULT_ANTHROPIC_MODEL,
    content,
    stop_reason,
    stop_sequence: null,
    usage: { input_tokens: 10, output_tokens: 5 },
  };
}

describe("anthropicRequest", () => {
  it("sends one user turn: the prompt, then base64 image blocks, with a JSON schema output format", () => {
    const req = anthropicRequest("Analyze", schema, [JPEG], undefined, {});
    expect(req.model).toBe(DEFAULT_ANTHROPIC_MODEL);
    expect(req.max_tokens).toBeGreaterThanOrEqual(1024);
    expect(req.output_config).toEqual({ effort: "medium", format: { type: "json_schema", schema } });
    expect(req.messages).toEqual([
      {
        role: "user",
        content: [
          { type: "text", text: "Analyze" },
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: JPEG.base64 } },
        ],
      },
    ]);
    // Sampling parameters are rejected by current models; prefill is not used.
    expect(req).not.toHaveProperty("temperature");
  });

  it("labels several images in order, so the prompt can say image 1 and image 2", () => {
    const req = anthropicRequest("Compare", schema, [JPEG, PNG], undefined, {});
    const content = req.messages[0].content as { type: string; text?: string; source?: { media_type: string } }[];
    expect(content.map((b) => b.text ?? b.source?.media_type)).toEqual([
      "Compare",
      "Image 1:",
      "image/jpeg",
      "Image 2:",
      "image/png",
    ]);
  });

  it("uses low effort for text-only calls (translations)", () => {
    expect(anthropicRequest("Translate", schema, [], undefined, {}).output_config?.effort).toBe("low");
  });

  it("uses the explicit model, then ANTHROPIC_MODEL, and ANTHROPIC_EFFORT when valid", () => {
    expect(anthropicRequest("p", schema, [], "claude-sonnet-5-5", { ANTHROPIC_MODEL: "x" }).model).toBe("claude-sonnet-5-5");
    expect(anthropicRequest("p", schema, [], undefined, { ANTHROPIC_MODEL: "claude-opus-5-5" }).model).toBe("claude-opus-5-5");
    expect(anthropicRequest("p", schema, [], undefined, { ANTHROPIC_EFFORT: "medium" }).output_config?.effort).toBe("medium");
    expect(anthropicRequest("p", schema, [], undefined, { ANTHROPIC_EFFORT: "turbo" }).output_config?.effort).toBe("low");
  });
});

describe("claudeMediaType", () => {
  it("trusts the bytes over the declared type and rejects types Claude cannot read", () => {
    expect(claudeMediaType(PNG)).toBe("image/png");
    expect(claudeMediaType({ mime: "image/png", base64: JPEG.base64 })).toBe("image/jpeg");
    expect(claudeMediaType({ mime: "image/jpg", base64: "AAAA" })).toBe("image/jpeg");
    expect(() => claudeMediaType({ mime: "image/heic", base64: "AAAA" })).toThrow(/heic/);
  });
});

describe("parsing", () => {
  it("reads the JSON from the text blocks and skips thinking blocks", () => {
    const out = parseAnthropicMessage(
      message([
        { type: "thinking", thinking: "", signature: "sig" },
        { type: "text", text: '{"ok":' },
        { type: "text", text: "true}" },
      ]) as never,
    );
    expect(out).toEqual({ ok: true });
  });

  it("tolerates code fences and prose around the JSON", () => {
    expect(parseJsonText('```json\n{"ok":false}\n```')).toEqual({ ok: false });
    expect(parseJsonText('Here you go: {"ok":true} Done.')).toEqual({ ok: true });
    expect(() => parseJsonText("no json here")).toThrow(/no JSON/);
  });

  it("throws on a refusal or a cut-off answer instead of returning half a verdict", () => {
    expect(() => parseAnthropicMessage(message([], "refusal") as never)).toThrow(/declined/);
    expect(() => parseAnthropicMessage(message([{ type: "text", text: '{"ok":' }], "max_tokens") as never)).toThrow(
      /cut off/,
    );
  });
});

describe("anthropicJson", () => {
  it("posts to the Messages API with the key and parses the answer", async () => {
    const fetchMock = vi.fn(async (_url: string | URL | Request, _init?: RequestInit) =>
      Response.json(message([{ type: "text", text: '{"ok":true}' }])),
    );
    const out = await anthropicJson("Compare", schema, [JPEG], undefined, new AbortController().signal, {
      env: { ANTHROPIC_API_KEY: "test-key", ANTHROPIC_BASE_URL: "https://gw.example/anthropic" },
      fetch: fetchMock as unknown as typeof fetch,
    });
    expect(out).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://gw.example/anthropic/v1/messages");
    const headers = new Headers(init!.headers);
    // SDK 1.x sends the API key as a bearer token.
    expect(headers.get("authorization")).toBe("Bearer test-key");
    expect(headers.get("anthropic-version")).toBeTruthy();
    const body = JSON.parse(String(init!.body));
    expect(body.output_config.format).toEqual({ type: "json_schema", schema });
    expect(body.messages[0].content[1].source.data).toBe(JPEG.base64);
  });

  it("throws without a key, before any request", async () => {
    const fetchMock = vi.fn();
    await expect(
      anthropicJson("p", schema, [], undefined, new AbortController().signal, {
        env: {},
        fetch: fetchMock as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/ANTHROPIC_API_KEY/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("surfaces an API error after one retry on 529/5xx, and does not retry a 400", async () => {
    const busy = vi.fn(async () => Response.json({ type: "error", error: { type: "overloaded_error", message: "busy" } }, { status: 529 }));
    await expect(
      anthropicJson("p", schema, [], undefined, new AbortController().signal, {
        env: { ANTHROPIC_API_KEY: "k" },
        fetch: busy as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/529/);
    expect(busy).toHaveBeenCalledTimes(2);

    const bad = vi.fn(async () => Response.json({ type: "error", error: { type: "invalid_request_error", message: "bad" } }, { status: 400 }));
    await expect(
      anthropicJson("p", schema, [], undefined, new AbortController().signal, {
        env: { ANTHROPIC_API_KEY: "k" },
        fetch: bad as unknown as typeof fetch,
      }),
    ).rejects.toThrow(/400/);
    expect(bad).toHaveBeenCalledTimes(1);
  });

  it("stops when the caller's signal aborts (the 15 s budget)", async () => {
    const hang = vi.fn(
      (_url: string | URL | Request, init?: RequestInit) =>
        new Promise<Response>((_, reject) => init?.signal?.addEventListener("abort", () => reject(init.signal!.reason))),
    );
    const controller = new AbortController();
    const pending = anthropicJson("p", schema, [], undefined, controller.signal, {
      env: { ANTHROPIC_API_KEY: "k" },
      fetch: hang as unknown as typeof fetch,
    });
    await vi.waitFor(() => expect(hang).toHaveBeenCalled());
    controller.abort(new Error("AI call timed out after 15000 ms"));
    await expect(pending).rejects.toThrow(/abort/i);
    expect(hang).toHaveBeenCalledTimes(1);
  });
});
