import { describe, expect, it, vi } from "vitest";
import { precheck, sha256Hex, type PrecheckDeps } from "./precheck.ts";

const NOW = new Date("2026-12-12T15:00:00.000Z");
const before = new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]);
const after = new Uint8Array([0xff, 0xd8, 0xff, 4, 5, 6]);
const justNow = { capturedAt: "2026-12-12T14:58:00.000Z" };

function deps(overrides: Partial<PrecheckDeps> = {}): PrecheckDeps {
  return {
    now: () => NOW,
    isKnownPhoto: async () => false,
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
  it("passes a fresh, new photo of the same spot with the problem gone", async () => {
    const vision = vi.fn(deps().vision!);
    const r = await precheck(before, after, "plumbing", justNow, deps({ vision }));
    expect(r).toMatchObject({ sameSpot: true, problemGone: true, reused: false, fresh: true, pass: true });
    expect(r.reasons.join(" ")).toContain("No water under the sink.");
    const images = vision.mock.calls[0][2];
    expect(images).toHaveLength(2);
    expect(images[0]).toEqual({ mime: "image/jpeg", base64: Buffer.from(before).toString("base64") });
  });

  it("precheck flags a reused photo", async () => {
    const known = sha256Hex(after);
    const isKnownPhoto = vi.fn(async (sha: string) => sha === known);
    const r = await precheck(before, after, "plumbing", justNow, deps({ isKnownPhoto }));
    expect(isKnownPhoto).toHaveBeenCalledWith(known);
    expect(r.reused).toBe(true);
    expect(r.pass).toBe(false);
    expect(r.reasons.join(" ")).toMatch(/used before/i);

    // Uploading the before photo itself as the "after" photo is also reuse.
    const same = await precheck(before, before, "plumbing", justNow, deps());
    expect(same.reused).toBe(true);
    expect(same.pass).toBe(false);
  });

  it("precheck marks a photo older than 10 minutes as not fresh", async () => {
    const old = await precheck(before, after, "plumbing", { capturedAt: "2026-12-12T14:49:59.000Z" }, deps());
    expect(old.fresh).toBe(false);
    expect(old.pass).toBe(false);
    expect(old.reasons[0]).toMatch(/not taken in the last 10 minutes/);

    const edge = await precheck(before, after, "plumbing", { capturedAt: "2026-12-12T14:50:00.000Z" }, deps());
    expect(edge.fresh).toBe(true);

    const garbage = await precheck(before, after, "plumbing", { capturedAt: "yesterday" }, deps());
    expect(garbage.fresh).toBe(false);
  });

  it("fails a photo of a different spot or with the problem still visible", async () => {
    const r = await precheck(
      before,
      after,
      "mold_leak",
      justNow,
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
    const r = await precheck(before, after, "plumbing", justNow, deps({ vision: hang, timeoutMs: 20 }));
    expect(r.reasons).toContain("AI check unavailable, estimated");
    expect(r).toMatchObject({ sameSpot: true, problemGone: true, reused: false, fresh: true, pass: true });

    // The local checks still apply when the model is down.
    const stale = await precheck(
      before,
      after,
      "plumbing",
      { capturedAt: "2026-12-12T10:00:00.000Z" },
      deps({ vision: async () => Promise.reject(new Error("boom")) }),
    );
    expect(stale.fresh).toBe(false);
    expect(stale.pass).toBe(false);
    expect(stale.reasons).toContain("AI check unavailable, estimated");
  });

  it("falls back when the model answers in the wrong shape", async () => {
    const r = await precheck(before, after, "plumbing", justNow, deps({ vision: async () => ({ sameSpot: "yes" }) }));
    expect(r.reasons).toContain("AI check unavailable, estimated");
  });

  it("fails closed when there is no before photo to compare with", async () => {
    const vision = vi.fn(deps().vision!);
    const r = await precheck(new Uint8Array(), after, "plumbing", justNow, deps({ vision }));
    expect(vision).not.toHaveBeenCalled();
    expect(r.sameSpot).toBe(false);
    expect(r.pass).toBe(false);
  });
});
