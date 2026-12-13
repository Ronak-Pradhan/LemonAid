import { afterEach, expect, it, vi } from "vitest";
import { lookupBuilding } from "../nyc/address.ts";
import { buildingHistory } from "../nyc/hpd.ts";
import { addressReport } from "./report.ts";

vi.mock("../nyc/address.ts", () => ({ lookupBuilding: vi.fn() }));
vi.mock("../nyc/hpd.ts", () => ({ buildingHistory: vi.fn() }));

afterEach(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

it("returns partial data within 12 seconds including time spent resolving the address", async () => {
  vi.useFakeTimers();
  vi.stubEnv("MOCK_STRING", "1");
  const building = { bbl: "2033150044", address: "2800 CRESTON AVENUE", borough: "Bronx", lat: 40.8665, lon: -73.8943 };
  vi.mocked(lookupBuilding).mockImplementation(() => new Promise(resolve => setTimeout(() => resolve(building), 6500)));
  vi.mocked(buildingHistory).mockImplementation(() => new Promise(() => {}));
  vi.stubGlobal("fetch", vi.fn(async () => Response.json([{ latitude: "40.8666", longitude: "-73.8939", open: "3" }])));
  const pending = addressReport(building.address);
  await vi.advanceTimersByTimeAsync(11999);
  const report = await pending;
  expect(lookupBuilding).toHaveBeenCalledWith(building.address);
  expect(buildingHistory).toHaveBeenCalledWith(building.bbl);
  expect(report.city).toEqual({ building, categories: [], timeline: [] });
  expect(report.repairSpeed).toMatchObject({ confirmedRepairs: 5, demo: true });
  expect(report.nearbyViolations).toEqual([{ lat: 40.8666, lon: -73.8939, open: 3 }]);
  expect(report.runLog).toContainEqual(expect.objectContaining({ site: "Building history", ok: false }));
});

it("stops before enrichment when T9 cannot match the address", async () => {
  vi.mocked(lookupBuilding).mockResolvedValue(null);
  await expect(addressReport("999 Unknown St")).rejects.toMatchObject({ status: 404 });
  expect(buildingHistory).not.toHaveBeenCalled();
});

it("resolves a listing and keeps independently sourced rent, review, deed and TinEye results", async () => {
  const building = { bbl: "2033150044", address: "2800 CRESTON AVENUE, Bronx, NY 10458", borough: "Bronx", lat: 40.8665, lon: -73.8943 };
  const listing = "https://streeteasy.com/building/example";
  const review = "https://www.openigloo.com/building/example";
  const photo = "https://images.example.com/unit.jpg";
  const a = "https://www.realtor.com/realestateandhomes-detail/unit-a";
  const b = "https://www.realtor.com/realestateandhomes-detail/unit-b";
  vi.stubEnv("STRING_API_KEY", "test");
  vi.stubEnv("MOCK_STRING", "0");
  vi.mocked(lookupBuilding).mockResolvedValue(building);
  vi.mocked(buildingHistory).mockResolvedValue({ timeline: [], categories: [] });
  vi.stubGlobal("fetch", vi.fn(async (input: string, init: RequestInit) => {
    const url = new URL(input);
    if (url.hostname === "request.usestring.ai") {
      expect(init.headers).toMatchObject({ Authorization: "Bearer test" });
      const args = JSON.parse(String(init.body));
      if (url.pathname === "/v1/search") return Response.json({ results: [{ url: review }] });
      if (args.url === listing) return Response.json({ address: building.address, lister: "Demo LLC", photos: [photo] });
      if (args.url === review) return Response.json({ street: "2800 Creston Avenue", borough: "Bronx", quotes: ["Demo review excerpt."] });
      if (args.url === "https://www.realtor.com/apartments/10458") return Response.json({ listings: [
        { url: a, zip: "10458", monthlyUsd: 2000 }, { url: b, zip: "10458", monthlyUsd: 3000 },
        { url: a + "?tracking=1", zip: "10458", monthlyUsd: 2000 }, { url: a, zip: "10001", monthlyUsd: 8000 },
      ] });
      if (new URL(args.url).hostname === "tineye.com") {
        expect(new URL(args.url).searchParams.get("url")).toBe(photo);
        return Response.json({ matchPages: [listing, "https://example.com/another-listing"] });
      }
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
  expect(report.scamFlags).toEqual({ reusedPhotoUrls: [photo], listerMatchesDeedOwner: true });
  expect(report.runLog).toContainEqual(expect.objectContaining({ site: "HPD nearby violations", ok: false }));
});

it("handles an unreadable String source without inventing rents or reviews", async () => {
  vi.stubEnv("STRING_API_KEY", "test");
  vi.stubEnv("MOCK_STRING", "0");
  vi.mocked(lookupBuilding).mockResolvedValue({
    bbl: "1000000001", address: "123 Demo St, New York, NY 10001", borough: "Manhattan", lat: 40.75, lon: -73.99,
  });
  vi.mocked(buildingHistory).mockResolvedValue({ categories: [], timeline: [] });
  vi.stubGlobal("fetch", vi.fn(async (raw: string) => raw.includes("usestring.ai")
    ? Response.json({ extracted: false, data: "Page unavailable" })
    : Response.json([])));
  const report = await addressReport("123 Demo St");
  expect(report.rent).toBeNull();
  expect(report.quotes).toEqual([]);
  expect(report.repairSpeed.confirmedRepairs).toBe(0);
  expect(report.scamFlags.listerMatchesDeedOwner).toBeNull();
  expect(report.runLog.filter(row => !row.ok).map(row => row.site).sort()).toEqual(expect.arrayContaining(["Realtor.com asking rents", "openigloo reviews"]));
  expect(report.discussions).toEqual([]);
  expect(report.additionalRentals).toEqual([]);
});
