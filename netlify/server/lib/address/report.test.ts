import { afterEach, describe, expect, it, vi } from "vitest";
import type { BuildingInfo } from "../../../../shared/contract.ts";
import { buildHistory } from "../nyc/building.ts";
import { buildAddressReport, namesMatch, type AddressSources } from "./report.ts";

const building: BuildingInfo = {
  bbl: "1010327501",
  bin: "1087264",
  address: "350 WEST 42 STREET, New York, NY, USA",
  borough: "Manhattan",
  lat: 40.757966,
  lon: -73.992263,
};

const never = <T>() => new Promise<T>(() => {});

function sources(overrides: Partial<AddressSources> = {}): AddressSources {
  return {
    listing: async () => null,
    locate: async () => ({ building, zip: "10036" }),
    city: async (b) =>
      buildHistory(b, { complaints: [{ unique_key: "1", created_date: "2026-11-02", complaint_type: "HEAT/HOT WATER" }], violations: [] }, []),
    repairSpeed: async () => ({ medianDays: 6, confirmedRepairs: 3, demo: false }),
    rent: async () => ({ medianUsd: 4250, sampleSize: 12, sources: ["https://example.com/rent"] }),
    quotes: async () => [{ text: "Heat went out twice last winter.", sourceUrl: "https://example.com/q", site: "example.com" }],
    nearby: async () => [{ lat: 40.7605, lon: -73.9911, open: 148 }],
    photoReuse: async () => [],
    deedOwner: async () => null,
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe("buildAddressReport", () => {
  it("address report returns within 12 s with partial data when a source fails", async () => {
    vi.useFakeTimers();
    const started = Date.now();
    let settled = false;
    const pending = buildAddressReport(
      "350 W 42nd St, New York, NY",
      sources({
        rent: never, // String hangs
        quotes: async () => {
          throw new Error("String returned HTTP 502");
        },
        nearby: never, // Socrata hangs
      }),
    ).then((r) => {
      settled = true;
      return r;
    });

    await vi.advanceTimersByTimeAsync(12_000);
    expect(settled).toBe(true);
    const report = (await pending)!;
    expect(Date.now() - started).toBeLessThanOrEqual(12_000);

    // The sources that answered are there.
    expect(report.building).toEqual(building);
    expect(report.city.timeline).toHaveLength(1);
    expect(report.repairSpeed).toEqual({ medianDays: 6, confirmedRepairs: 3, demo: false });
    // The failed ones hold empty values instead of breaking the report.
    expect(report.rent).toBeNull();
    expect(report.quotes).toEqual([]);
    expect(report.nearbyViolations).toEqual([]);
    expect(report.scamFlags).toEqual({ reusedPhotoUrls: [], listerMatchesDeedOwner: null });

    const log = Object.fromEntries(report.runLog.map((r) => [r.site, r.ok]));
    expect(log).toMatchObject({ "NYC GeoSearch": true, "NYC 311 and HPD records": true, "Asking rent (String)": false, "Tenant quotes (String)": false, "HPD open violations nearby": false });
    expect(report.runLog.every((r) => r.ms >= 0 && r.ms <= 12_000)).toBe(true);
  });

  it("returns null when no NYC building matches", async () => {
    expect(await buildAddressReport("1 Nowhere Lane", sources({ locate: async () => null }))).toBeNull();
  });

  it("falls back to seeded demo repair speed when the store fails", async () => {
    const report = (await buildAddressReport("350 W 42nd St", sources({ repairSpeed: async () => Promise.reject(new Error("blobs down")) })))!;
    expect(report.repairSpeed.demo).toBe(true);
    expect(report.repairSpeed.medianDays).toBeGreaterThan(0);
    expect(report.runLog.find((r) => r.site === "LemonAid repair records")?.ok).toBe(false);
  });

  it("a pasted listing runs the scam checks: reused photos and lister vs deed owner", async () => {
    const photoReuse = vi.fn(async (urls: string[]) => urls.slice(0, 1));
    const report = (await buildAddressReport(
      "https://listings.example.com/rental/123",
      sources({
        listing: async () => ({ address: "350 W 42nd St, New York, NY", photoUrls: ["https://img.example.com/a.jpg", "https://img.example.com/b.jpg"], listerName: "Sunny Rentals Inc" }),
        photoReuse,
        deedOwner: async () => "ORION 42 OWNER LLC",
      }),
    ))!;
    expect(photoReuse).toHaveBeenCalledWith(["https://img.example.com/a.jpg", "https://img.example.com/b.jpg"]);
    expect(report.scamFlags).toEqual({ reusedPhotoUrls: ["https://img.example.com/a.jpg"], listerMatchesDeedOwner: false });
    expect(report.runLog.map((r) => r.site)).toContain("Listing page (String)");
  });

  it("matches owner names ignoring case, punctuation and company suffixes", () => {
    expect(namesMatch("Orion 42 Owner, L.L.C.", "ORION 42 OWNER LLC")).toBe(true);
    expect(namesMatch("Sunny Rentals Inc", "ORION 42 OWNER LLC")).toBe(false);
  });
});
