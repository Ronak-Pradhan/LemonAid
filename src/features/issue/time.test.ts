import { describe, expect, it } from "vitest";
import { elapsed, parts, perDayUsd } from "./time.ts";

const NOW = Date.parse("2026-12-13T12:00:00Z");
const ago = (secs: number) => new Date(NOW - secs * 1000).toISOString();

describe("repair clock time", () => {
  it("spells units so minutes can't be read as months", () => {
    expect(elapsed(ago(60), NOW)).toBe("1 min");
    expect(elapsed(ago(3 * 3600 + 12 * 60), NOW)).toBe("3 h 12 min");
    expect(elapsed(ago(6 * 86_400 + 14 * 3600), NOW)).toBe("6 d 14 h");
  });
  it("splits into d/h/m/s and never goes negative", () => {
    expect(parts(ago(86_400 + 3661), NOW)).toEqual({ d: 1, h: 1, m: 1, s: 1 });
    expect(parts(ago(-500), NOW)).toEqual({ d: 0, h: 0, m: 0, s: 0 });
  });
  it("per-day abatement matches the server formula ($2,400 rent, 15% -> about $11.84)", () => {
    expect(perDayUsd(2400, 15)).toBeCloseTo(11.84, 2);
  });
});
