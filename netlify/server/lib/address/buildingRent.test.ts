import { describe, expect, it } from "vitest";
import { canonicalStreet, validateBuildingRent } from "./buildingRent.ts";

const row = { unit: "25C", street: "180 Ashland Pl", bedrooms: 0, bathrooms: 1,
  monthlyUsd: 3500, netEffectiveUsd: 3300, squareFeet: 480, available: true };
const data = { buildingName: "Test building", street: "180 Ashland Place", borough: "Brooklyn", zip: "11217", units: [row] };
const parse = (value: Record<string, unknown>) => validateBuildingRent(value, "180 ASHLAND PLACE", "Brooklyn", "11217", "https://example.com", "2026-12-13T00:00:00Z");

describe("building rental validation", () => {
  it("normalizes street abbreviations and ordinals", () => {
    expect(canonicalStreet("180 Ashland Pl")).toBe(canonicalStreet("180 ASHLAND PLACE"));
    expect(canonicalStreet("350 West 42nd Street")).toBe(canonicalStreet("350 WEST 42 STREET"));
  });
  it("retains studio and gross versus net effective prices", () => {
    expect(parse(data)?.units[0]).toMatchObject({ bedrooms: 0, monthlyUsd: 3500, netEffectiveUsd: 3300 });
  });
  it("rejects other buildings and wrong boroughs or ZIPs", () => {
    expect(parse({ ...data, street: "300 Ashland Place" })).toBeNull();
    expect(parse({ ...data, borough: "Manhattan" })).toBeNull();
    expect(parse({ ...data, zip: "10001" })).toBeNull();
  });
  it("rejects nearby units, closed units, uncertain prices and fees", () => {
    expect(parse({ ...data, units: [
      { ...row, street: "300 Ashland Place" }, { ...row, available: false },
      { ...row, bedrooms: -1 }, { ...row, monthlyUsd: 29 }, { ...row, unit: "studio" },
    ] })).toBeNull();
  });
  it("deduplicates units and orders bedroom groups", () => {
    expect(parse({ ...data, units: [row, { ...row, unit: "25-c" }, { ...row, unit: "26A", bedrooms: 2, monthlyUsd: 7000 }] })?.units.map(u => u.bedrooms)).toEqual([0,2]);
  });
});
