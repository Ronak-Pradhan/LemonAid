import { describe, expect, it } from "vitest";
import { CATEGORIES } from "../../../shared/contract.ts";
import { ABATEMENT_LABEL, abatementTable, estimate } from "./abatement.ts";

const NOW = new Date("2026-12-12T15:00:00.000Z");
const daysBefore = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

describe("estimate", () => {
  it("no hot water, $2,400 rent, 21 days -> about $248-$414", () => {
    const e = estimate("heat_hot_water", 2400, daysBefore(21), NOW);
    expect(e.days).toBe(21);
    expect(e.lowPct).toBe(15);
    expect(e.highPct).toBe(25);
    expect(e.lowUsd).toBe(248);
    expect(e.highUsd).toBe(414);
    expect(e.label).toBe("Estimate based on past NYC court decisions. Not legal advice. Keep paying rent.");
    expect(e.sources.length).toBeGreaterThan(0);
  });

  it("counts whole days only", () => {
    const e = estimate("heat_hot_water", 2400, new Date(NOW.getTime() - 21.9 * 86_400_000).toISOString(), NOW);
    expect(e.days).toBe(21);
  });

  it("days never negative when from is in the future", () => {
    const e = estimate("pests", 2000, "2027-01-15T00:00:00.000Z", NOW);
    expect(e.days).toBe(0);
    expect(e.lowUsd).toBe(0);
    expect(e.highUsd).toBe(0);
  });

  it("rejects a bad date or rent", () => {
    expect(() => estimate("pests", 2000, "not a date", NOW)).toThrow();
    expect(() => estimate("pests", -5, daysBefore(3), NOW)).toThrow();
  });
});

describe("abatement table", () => {
  it("every category has a range and at least one source", () => {
    for (const c of CATEGORIES) {
      const row = abatementTable[c];
      expect(row, c).toBeDefined();
      expect(row.lowPct, c).toBeGreaterThan(0);
      expect(row.highPct, c).toBeGreaterThanOrEqual(row.lowPct);
      expect(row.highPct, c).toBeLessThanOrEqual(100);
      expect(row.basis.length, c).toBeGreaterThan(20);
      expect(row.sources.length, c).toBeGreaterThan(0);
      for (const s of row.sources) expect(s, c).toMatch(/^https:\/\//);
    }
    expect(ABATEMENT_LABEL).not.toMatch(/\u2014/);
  });
});
