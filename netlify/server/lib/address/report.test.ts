import { afterEach, expect, it, vi } from "vitest";
import { lookupBuilding } from "../nyc/address.ts";
import { buildingHistory } from "../nyc/hpd.ts";
import { addressReport } from "./report.ts";
import { normalizeParty } from "./city.ts";

vi.mock("../nyc/address.ts", () => ({ lookupBuilding: vi.fn() }));
vi.mock("../nyc/hpd.ts", () => ({ buildingHistory: vi.fn() }));
// Repair speed reads LemonAid's store; keep it empty (seeded demo numbers) unless a test fills it.
const store = vi.hoisted(() => ({ backend: null as null | import("../store.ts").Backend }));
vi.mock("../store.ts", async (importOriginal) => {
  const real = await importOriginal<typeof import("../store.ts")>();
  return { ...real, getStore: async () => ({ backend: store.backend ?? real.memoryBackend() }) };
});

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

it("returns partial data within 31 seconds including time spent resolving the address", async () => {
  vi.useFakeTimers();
  vi.stubEnv("MOCK_STRING", "1");
  const building = { bbl: "2033150044", address: "2800 CRESTON AVENUE", borough: "Bronx", lat: 40.8665, lon: -73.8943 };
  vi.mocked(lookupBuilding).mockImplementation(() => new Promise(resolve => setTimeout(() => resolve(building), 6500)));
  vi.mocked(buildingHistory).mockImplementation(() => new Promise(() => {}));
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([{ latitude: "40.8666", longitude: "-73.8939", open: "3" }])));
  const pending = addressReport(building.address);
  await vi.advanceTimersByTimeAsync(30999);
  const report = await pending;
  expect(lookupBuilding).toHaveBeenCalledWith(building.address);
  expect(buildingHistory).toHaveBeenCalledWith(building.bbl);
  expect(report.city).toEqual({ building, categories: [], timeline: [] });
  expect(report.repairSpeed).toEqual({ medianDays: 0, confirmedRepairs: 0, demo: false });
  expect(report.nearbyViolations).toEqual([{ lat: 40.8666, lon: -73.8939, open: 3 }]);
  expect(report.runLog).toContainEqual(expect.objectContaining({ site: "Building history", ok: false }));
});

it("stops before enrichment when T9 cannot match the address", async () => {
  vi.mocked(lookupBuilding).mockResolvedValue(null);
  await expect(addressReport("999 Unknown St")).rejects.toMatchObject({ status: 404 });
  expect(buildingHistory).not.toHaveBeenCalled();
});

it("resolves a listing and keeps independently sourced rent, review and deed results", async () => {
  const building = { bbl: "2033150044", address: "2800 CRESTON AVENUE, Bronx, NY 10458", borough: "Bronx", lat: 40.8665, lon: -73.8943 };
  const listing = "https://streeteasy.com/building/example";
  const review = "https://www.openigloo.com/building/example";
  const a = "https://www.realtor.com/realestateandhomes-detail/unit-a";
  const b = "https://www.realtor.com/realestateandhomes-detail/unit-b";
  vi.stubEnv("STRING_API_KEY", "test");
  vi.stubEnv("MOCK_STRING", "0");
  vi.mocked(lookupBuilding).mockResolvedValue(building);
  vi.mocked(buildingHistory).mockResolvedValue({
    categories: [],
    timeline: [],
    cityRepairStats: {
      complaints: null,
      violations: null,
      openViolations: 0,
      closedViolations: 0,
      periodYears: 2,
      categories: []
    }
  });
  vi.stubGlobal("fetch", vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input);
    if (url.hostname === "request.usestring.ai") {
      expect(init.headers).toMatchObject({ Authorization: "Bearer test" });
      const args = JSON.parse(String(init.body));
      if (url.pathname === "/v1/search") return Response.json({ results: [{ url: review }] });
      if (args.url === listing) return Response.json({ address: building.address, lister: "Demo LLC" });
      if (args.url === review) return Response.json({ street: "2800 Creston Avenue", borough: "Bronx", quotes: ["Demo review excerpt."] });
      if (args.url === "https://www.realtor.com/apartments/10458") return Response.json({ listings: [
        { url: a, zip: "10458", monthlyUsd: 2000 }, { url: b, zip: "10458", monthlyUsd: 3000 },
        { url: a + "?tracking=1", zip: "10458", monthlyUsd: 2000 }, { url: a, zip: "10001", monthlyUsd: 8000 },
      ] });
      // The listing photo check was dropped: nothing may ask for listing photos or reverse image search.
      expect(JSON.stringify(args)).not.toMatch(/tineye|photos/i);
    }
    if (url.pathname.includes("8h5j-fqxa")) return Response.json([{ document_id: "ABC1" }]);
    if (url.pathname.includes("bnx9-e6tj")) return Response.json([{ document_id: "ABC1", percent_trans: "100" }]);
    if (url.pathname.includes("636b-3b5g")) return Response.json([{ name: "DEMO, L.L.C." }]);
    throw new Error("unavailable");
  }));
  const report = await addressReport(listing);
  expect(lookupBuilding).toHaveBeenCalledWith(building.address);
  expect(report.rent).toEqual({ medianUsd: 2500, sampleSize: 2, sources: [a, b] });
  expect(report.quotes).toEqual([{ site: "openigloo", text: "Demo review excerpt.", sourceUrl: review }]);
  expect(report.scamFlags).toEqual({ listerMatchesDeedOwner: true });
  expect(report.runLog.map(row => row.code)).not.toContain("photos");
  expect(report.runLog).toContainEqual(expect.objectContaining({ site: "HPD nearby violations", ok: false }));
});

it("handles an unreadable String source without inventing rents or reviews", async () => {
  vi.stubEnv("STRING_API_KEY", "test");
  vi.stubEnv("MOCK_STRING", "0");
  vi.mocked(lookupBuilding).mockResolvedValue({
    bbl: "1000000001", address: "123 Demo St, New York, NY 10001", borough: "Manhattan", lat: 40.75, lon: -73.99,
  });
  vi.mocked(buildingHistory).mockResolvedValue({
    categories: [],
    timeline: [],
    cityRepairStats: {
      complaints: null,
      violations: null,
      openViolations: 0,
      closedViolations: 0,
      periodYears: 2,
      categories: []
    }
  });
  vi.stubGlobal("fetch", vi.fn(async (raw: string) => raw.includes("usestring.ai")
    ? Response.json({ extracted: false, data: "Page unavailable" })
    : Response.json([])));
  const report = await addressReport("123 Demo St");
  expect(report.rent).toBeNull();
  expect(report.quotes).toEqual([]);
  // No confirmed repairs: return unavailable statistics instead of seeded values.
  expect(report.repairSpeed).toMatchObject({ confirmedRepairs: 0, demo: false });
  expect(report.repairSpeed.medianDays).toBe(0);
  expect(report.scamFlags.listerMatchesDeedOwner).toBeNull();
  expect(report.runLog.filter(row => !row.ok).map(row => row.site).sort()).toEqual(expect.arrayContaining(["Realtor.com asking rents", "openigloo reviews"]));
  expect(report.discussions).toEqual([]);
  expect(report.additionalRentals).toEqual([]);
});

it("without a String key, rent and quotes replay saved copies and the run log says so", async () => {
  vi.stubEnv("MOCK_STRING", "1");
  const building = { bbl: "1010327501", address: "350 WEST 42 STREET, New York, NY 10036", borough: "Manhattan", lat: 40.758, lon: -73.992 };
  vi.mocked(lookupBuilding).mockResolvedValue(building);
  vi.mocked(buildingHistory).mockResolvedValue({
    categories: [],
    timeline: [],
    cityRepairStats: {
      complaints: null,
      violations: null,
      openViolations: 0,
      closedViolations: 0,
      periodYears: 2,
      categories: []
    }
  });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
  const report = await addressReport("350 W 42nd St, New York, NY");
  expect(report.rent).toMatchObject({ medianUsd: 4350, sampleSize: 48 });
  expect(report.quotes).toHaveLength(1);
  expect(report.quotes[0]).toMatchObject({ site: "reddit.com", sourceUrl: expect.stringContaining("reddit.com/r/AskNYC") });
  expect(report.repairSpeed).toEqual({ medianDays: 0, confirmedRepairs: 0, demo: false });
  const demoSites = report.runLog.filter(row => row.site.endsWith(" - demo data")).map(row => row.site).sort();
  expect(demoSites).toEqual(["Asking rents (String) - demo data", "Tenant quotes (String) - demo data"]);
  // Each row carries a stable code (localized on the client) and a demo flag.
  expect(report.runLog.filter(row => row.demo).map(row => row.code).sort()).toEqual(["quotes", "rent"]);
  // The saved quotes carry the day they were recorded, for the card's source line.
  expect(report.runLog.find(row => row.demo && row.code === "quotes")).toMatchObject({ savedAt: "2026-12-13" });
  expect(report.runLog.find(row => row.demo && row.code === "rent")).not.toHaveProperty("savedAt");
  expect(report.runLog).toContainEqual(expect.objectContaining({ site: "NYC address", code: "address", ok: true }));
  expect(report.runLog.find(row => row.code === "address")).not.toHaveProperty("demo");
});

it("a building with no recorded quotes gets none, even in demo mode", async () => {
  vi.stubEnv("MOCK_STRING", "1");
  vi.mocked(lookupBuilding).mockResolvedValue({ bbl: "1000000001", address: "123 Demo St, New York, NY 10001", borough: "Manhattan", lat: 40.75, lon: -73.99 });
  vi.mocked(buildingHistory).mockResolvedValue({
    categories: [],
    timeline: [],
    cityRepairStats: {
      complaints: null,
      violations: null,
      openViolations: 0,
      closedViolations: 0,
      periodYears: 2,
      categories: []
    }
  });
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
  const report = await addressReport("123 Demo St");
  expect(report.quotes).toEqual([]);
  expect(report.rent).not.toBeNull(); // citywide demo default, labeled in the run log
});

it("the demo listing runs the real ACRIS deed check and no photo check", async () => {
  vi.stubEnv("MOCK_STRING", "1");
  const building = { bbl: "3053570005", address: "260 OCEAN PARKWAY, Brooklyn, NY 11218", borough: "Brooklyn", lat: 40.64, lon: -73.97 };
  vi.mocked(lookupBuilding).mockResolvedValue(building);
  vi.mocked(buildingHistory).mockResolvedValue({
    categories: [],
    timeline: [],
    cityRepairStats: {
      complaints: null,
      violations: null,
      openViolations: 0,
      closedViolations: 0,
      periodYears: 2,
      categories: []
    }
  });
  vi.stubGlobal("fetch", vi.fn(async (input: string) => {
    const url = new URL(input);
    if (url.pathname.includes("8h5j-fqxa")) return Response.json([{ document_id: "FT_3740001452174" }]);
    if (url.pathname.includes("bnx9-e6tj")) return Response.json([{ document_id: "FT_3740001452174", percent_trans: "0" }]);
    if (url.pathname.includes("636b-3b5g")) return Response.json([{ name: "260 OCEAN TENANTS CORP" }]);
    return Response.json([]);
  }));
  const report = await addressReport("https://streeteasy.com/rental/demo-260-ocean-parkway");
  expect(lookupBuilding).toHaveBeenCalledWith("260 Ocean Parkway, Brooklyn");
  expect(report.scamFlags).toEqual({ listerMatchesDeedOwner: false });
  expect(report.runLog).toContainEqual(expect.objectContaining({ site: "ACRIS deed", ok: true }));
  expect(report.runLog.map(row => row.code)).not.toContain("photos");
});

it("with String live, the demo listing still replays (labeled) and runs the real ACRIS deed check", async () => {
  vi.stubEnv("STRING_API_KEY", "test");
  vi.stubEnv("MOCK_STRING", "0");
  const building = { bbl: "3053570005", address: "260 OCEAN PARKWAY, Brooklyn, NY 11218", borough: "Brooklyn", lat: 40.64, lon: -73.97 };
  vi.mocked(lookupBuilding).mockResolvedValue(building);
  vi.mocked(buildingHistory).mockResolvedValue({
    categories: [],
    timeline: [],
    cityRepairStats: {
      complaints: null,
      violations: null,
      openViolations: 0,
      closedViolations: 0,
      periodYears: 2,
      categories: []
    }
  });
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(input);
    if (url.hostname === "request.usestring.ai") {
      // The made-up demo URL must never be sent to String.
      expect(String(init?.body)).not.toContain("demo-260-ocean-parkway");
      return Response.json({});
    }
    if (url.pathname.includes("8h5j-fqxa")) return Response.json([{ document_id: "FT_3740001452174" }]);
    if (url.pathname.includes("bnx9-e6tj")) return Response.json([{ document_id: "FT_3740001452174", percent_trans: "0" }]);
    if (url.pathname.includes("636b-3b5g")) return Response.json([{ name: "260 OCEAN TENANTS CORP" }]);
    return Response.json([]);
  });
  vi.stubGlobal("fetch", fetchMock);
  const report = await addressReport("https://streeteasy.com/rental/demo-260-ocean-parkway");
  expect(lookupBuilding).toHaveBeenCalledWith("260 Ocean Parkway, Brooklyn");
  expect(report.scamFlags).toEqual({ listerMatchesDeedOwner: false });
  expect(report.runLog).toContainEqual(expect.objectContaining({ site: "Listing (demo listing)", code: "listing", demo: true, ok: true }));
  expect(report.runLog).toContainEqual(expect.objectContaining({ site: "ACRIS deed", ok: true }));
  expect(report.runLog.map(row => row.site)).not.toContain("Listing");
});

it("with String live, an unreadable listing falls back to the address in its URL", async () => {
  vi.stubEnv("STRING_API_KEY", "test");
  vi.stubEnv("MOCK_STRING", "0");
  const building = { bbl: "3053570005", address: "260 OCEAN PARKWAY, Brooklyn, NY 11218", borough: "Brooklyn", lat: 40.64, lon: -73.97 };
  vi.mocked(lookupBuilding).mockResolvedValue(building);
  vi.mocked(buildingHistory).mockResolvedValue({
    categories: [],
    timeline: [],
    cityRepairStats: {
      complaints: null,
      violations: null,
      openViolations: 0,
      closedViolations: 0,
      periodYears: 2,
      categories: []
    }
  });
  vi.stubGlobal("fetch", vi.fn(async (input: string) => new URL(input).hostname === "request.usestring.ai"
    ? new Response("upstream 404", { status: 502 })
    : Response.json([])));
  const report = await addressReport("https://streeteasy.com/building/260-ocean-parkway-brooklyn/4b");
  expect(lookupBuilding).toHaveBeenCalledWith("260 ocean parkway brooklyn");
  expect(report.building).toEqual(building);
  expect(report.scamFlags).toEqual({ listerMatchesDeedOwner: null });
  expect(report.runLog).toContainEqual(expect.objectContaining({ site: "Listing", ok: false }));
});

it("with String live, an unreadable listing with no address in its URL is a clear 422, not a 503", async () => {
  vi.stubEnv("STRING_API_KEY", "test");
  vi.stubEnv("MOCK_STRING", "0");
  vi.stubGlobal("fetch", vi.fn(async () => new Response("upstream 404", { status: 502 })));
  await expect(addressReport("https://streeteasy.com/rental/4812345")).rejects.toMatchObject({
    status: 422, message: expect.stringContaining("Enter the street address"),
  });
  expect(lookupBuilding).not.toHaveBeenCalled();
});

it("repair speed comes from resident-confirmed repairs in the store when there are some", async () => {
  const { memoryBackend } = await vi.importActual<typeof import("../store.ts")>("../store.ts");
  const backend = memoryBackend();
  const confirmed = (id: string, notice: string, fixedAt: string) => ({
    id, bbl: "1000000001", status: "confirmed", createdAt: notice, noticeSentAt: notice, attempts: [{ n: 1, startedAt: notice, fixedAt }],
  });
  await backend.setJSON("issues/a", confirmed("a", "2026-11-01T00:00:00Z", "2026-11-05T00:00:00Z"));
  await backend.setJSON("issues/b", confirmed("b", "2026-11-01T00:00:00Z", "2026-11-07T00:00:00Z"));
  await backend.setJSON("issues/c", { ...confirmed("c", "2026-11-01T00:00:00Z", "2026-11-02T00:00:00Z"), status: "not_disputed" });
  store.backend = backend;
  try {
    vi.stubEnv("MOCK_STRING", "1");
    vi.mocked(lookupBuilding).mockResolvedValue({ bbl: "1000000001", address: "123 Demo St", borough: "Manhattan", lat: 40.75, lon: -73.99 });
    vi.mocked(buildingHistory).mockResolvedValue({
    categories: [],
    timeline: [],
    cityRepairStats: {
      complaints: null,
      violations: null,
      openViolations: 0,
      closedViolations: 0,
      periodYears: 2,
      categories: []
    }
  });
    vi.stubGlobal("fetch", vi.fn(async () => Response.json([])));
    const report = await addressReport("123 Demo St");
    expect(report.repairSpeed).toEqual({ medianDays: 5, confirmedRepairs: 2, demo: false });
  } finally {
    store.backend = null;
  }
});

it("owner names match across punctuation and company suffixes", () => {
  expect(normalizeParty("Demo, L.L.C.")).toBe(normalizeParty("DEMO LLC"));
  expect(normalizeParty("Ocean Parkway Prime Rentals LLC")).not.toBe(normalizeParty("260 OCEAN TENANTS CORP"));
});
