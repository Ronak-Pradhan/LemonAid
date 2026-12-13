import { describe, expect, it, vi } from "vitest";
import { precheck, precheckPrompt, type PrecheckDeps } from "./precheck.ts";

const before = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
const after = new Uint8Array([0xff, 0xd8, 0xff, 4, 5, 6]);
const PLUMBING = { category: "plumbing" as const };
const META = {};

function deps(overrides: Partial<PrecheckDeps> = {}): PrecheckDeps {
  return {
    vision: async () => ({
      sameSpot: true,
      sameSpotReason: "Same sink and tiles.",
      problemGone: true,
      problemReason: "No water under the sink.",
    }),
    ...overrides,
  };
}

describe("precheck", () => {
  it("passes a photo of the same spot with the problem gone", async () => {
    const vision = vi.fn(deps().vision!);
    const r = await precheck(before, after, PLUMBING, META, deps({ vision }));
    expect(r).toEqual(expect.objectContaining({ sameSpot: true, problemGone: true, pass: true }));
    expect(r.reasons.join(" ")).toContain("No water under the sink.");
    const images = vision.mock.calls[0][2];
    expect(images).toHaveLength(2);
    expect(images[0]).toEqual({ mime: "image/jpeg", base64: Buffer.from(before).toString("base64") });
  });

  it("judges only what the photo shows: no freshness or reuse checks (Dec 13)", async () => {
    // A photo taken earlier (a prepared demo photo) and even the same bytes as the
    // before photo are judged by the model alone; no capture time is asked for.
    const same = await precheck(before, before, PLUMBING, META, deps());
    expect(same.pass).toBe(true);
    expect(same).not.toHaveProperty("reused");
    expect(same).not.toHaveProperty("fresh");
    expect(same.reasons.join(" ")).not.toMatch(/10 minutes|used before/i);
  });

  it("fails a photo of a different spot or with the problem still visible", async () => {
    const r = await precheck(
      before,
      after,
      { category: "mold_leak" },
      META,
      deps({
        vision: async () => ({
          sameSpot: false,
          sameSpotReason: "This is a different room.",
          problemGone: false,
          problemReason: "Can't tell.",
        }),
      }),
    );
    expect(r).toMatchObject({ sameSpot: false, problemGone: false, pass: false });
    expect(r.reasons[0]).toContain("This is a different room.");
  });

  it("precheck falls back to the fixture when the model times out", async () => {
    const hang = () => new Promise<unknown>(() => {});
    const r = await precheck(before, after, PLUMBING, META, deps({ vision: hang, timeoutMs: 20 }));
    expect(r.reasons).toContain("AI check unavailable, estimated");
    expect(r).toMatchObject({ sameSpot: true, problemGone: true, pass: true });
  });

  it("falls back when the model answers in the wrong shape", async () => {
    const r = await precheck(before, after, PLUMBING, META, deps({ vision: async () => ({ sameSpot: "yes" }) }));
    expect(r.reasons).toContain("AI check unavailable, estimated");
  });

  it("keeps the model's sentences per check, in English and the resident's language", async () => {
    const vision = vi.fn(async (_prompt: string, _schema: object) => ({
      sameSpot: true,
      sameSpotReason: "Same sink and tiles",
      problemGone: false,
      problemReason: "Water is still under the sink.",
      sameSpotReasonLocal: "El mismo fregadero y azulejos",
      problemReasonLocal: "Sigue habiendo agua bajo el fregadero.",
    }));
    const r = await precheck(before, after, PLUMBING, { lang: "es" }, deps({ vision }));
    expect(r.details).toEqual({
      sameSpot: { en: "Same sink and tiles.", es: "El mismo fregadero y azulejos." },
      problemGone: { en: "Water is still under the sink.", es: "Sigue habiendo agua bajo el fregadero." },
    });
    // The schema asks for the local sentences only for a non-English resident.
    const schema = vision.mock.calls[0][1] as { required: string[] };
    expect(schema.required).toContain("problemReasonLocal");

    const english = vi.fn(deps().vision!);
    const en = await precheck(before, after, PLUMBING, { lang: "en" }, deps({ vision: english }));
    expect((english.mock.calls[0][1] as { required: string[] }).required).not.toContain("problemReasonLocal");
    expect(en.details).toEqual({ sameSpot: { en: "Same sink and tiles." }, problemGone: { en: "No water under the sink." } });
  });

  it("has no model sentences when the check is estimated", async () => {
    const r = await precheck(before, after, PLUMBING, META, deps({ vision: async () => Promise.reject(new Error("boom")) }));
    expect(r.details).toBeUndefined();
  });

  it("fails closed when there is no before photo to compare with", async () => {
    const vision = vi.fn(deps().vision!);
    const r = await precheck(new Uint8Array(), after, PLUMBING, META, deps({ vision }));
    expect(vision).not.toHaveBeenCalled();
    expect(r.sameSpot).toBe(false);
    expect(r.pass).toBe(false);
  });

  it("asks the model about the reported problem, in English when the record has it", async () => {
    const vision = vi.fn(deps().vision!);
    const detected = [
      {
        category: "plumbing" as const,
        label: "Fuga en la válvula",
        severity: "medium" as const,
        evidence: "Válvula corroída",
        confidence: 0.9,
        label_en: "Leak at the valve under the kitchen sink",
        evidence_en: "The valve is corroded, with green buildup",
      },
    ];
    await precheck(before, after, { category: "plumbing", detected }, META, deps({ vision }));
    const prompt = vision.mock.calls[0][0];
    expect(prompt).toContain("- Leak at the valve under the kitchen sink. What showed it: The valve is corroded, with green buildup.");
    expect(prompt).toContain("is the reported problem gone, so that it is no longer visible in image 2?");
    expect(prompt).not.toContain("Fuga");
    expect(prompt).toContain("the landlord says shows the repair");
    expect(prompt).not.toMatch(/\bpro\b/);
    expect(prompt).toContain("thermostat");
  });

  it("falls back to the category when nothing was detected", () => {
    const prompt = precheckPrompt({ category: "mold_leak", detected: [] });
    expect(prompt).toContain("type: Mold & leaks");
    expect(prompt).toContain("whatever is visibly wrong in image 1");
  });
});
