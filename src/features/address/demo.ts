import type { AddressReport, Target } from "./types.ts";

/*
  Stand-in used ONLY while GET /api/address answers 404 (T12 not merged), so the
  screen and the flyover can be reviewed. Every card shows the "Demo data" badge.
  Numbers and quotes here are invented placeholders, not facts about any building.
  Delete when T12 is on main.
*/
export function demoReport(t: Target): AddressReport {
  const around = (dLat: number, dLon: number, open: number) => ({ lat: t.lat + dLat, lon: t.lon + dLon, open });
  return {
    building: { bbl: t.bbl ?? "0000000000", bin: t.bin, address: t.label, borough: t.borough ?? "", lat: t.lat, lon: t.lon },
    repairSpeed: { medianDays: 9, confirmedRepairs: 14, demo: true },
    scamFlags: { reusedPhotoUrls: ["https://example.com/listing-photo-elsewhere"], listerMatchesDeedOwner: false },
    city: {
      building: { bbl: t.bbl ?? "0000000000", address: t.label, borough: t.borough ?? "", lat: t.lat, lon: t.lon },
      categories: [
        { category: "heat_hot_water", city: { complaints_2y: 23, open_violations: 2, last_date: "2026-11-30" }, tenant_reports: { count: 3 } },
        { category: "mold_leak", city: { complaints_2y: 8, open_violations: 1, last_date: "2026-10-12" }, tenant_reports: { count: 1 } },
        { category: "pests", city: { complaints_2y: 4, open_violations: 0 }, tenant_reports: { count: 0 } },
      ],
      timeline: [
        { date: "2026-11-30", source: "311", category: "heat_hot_water", text: "Heat complaint: no heat in apartment" },
        { date: "2026-11-02", source: "hpd", category: "heat_hot_water", text: "Class C violation: inadequate heat" },
        { date: "2026-10-12", source: "hpd", category: "mold_leak", text: "Class B violation: water leak in bathroom ceiling" },
      ],
    },
    rent: { medianUsd: 2650, sampleSize: 18, sources: ["https://example.com/rentals-nearby"] },
    quotes: [
      { text: "Heat goes out most winters and takes a few days to come back.", sourceUrl: "https://example.com/review-1", site: "Demo data" },
      { text: "The super is responsive, but repairs are often patched rather than fixed.", sourceUrl: "https://example.com/review-2", site: "Demo data" },
    ],
    nearbyViolations: [around(0.0012, 0.0006, 7), around(-0.0009, 0.0011, 3), around(0.0004, -0.0014, 12), around(-0.0015, -0.0005, 2)],
    runLog: [
      { site: "Rental listings", ms: 4200, ok: true },
      { site: "Tenant reviews", ms: 5100, ok: true },
      { site: "Photo reuse check", ms: 3900, ok: true },
    ],
  };
}
