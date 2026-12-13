// Ported from LemonAid 1 (app/api/building/route.test.mjs) to Vitest + Express.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import express from "express";
import type { BuildingResponse, CategoryHistory } from "../../../shared/contract.ts";
import { buildHistory } from "../lib/nyc/building.ts";
import { getCityRecords, resetNycCache } from "../lib/nyc/nyc.ts";
import { memoryBackend } from "../lib/store.ts";
import { createBuildingRouter } from "./building.ts";
import { addReport, listReports } from "./report.ts";

const building = {
  bbl: "3053570005",
  bin: "3125448",
  address: "260 Ocean Parkway, Brooklyn, NY, USA",
  borough: "Brooklyn",
  lat: 40.64,
  lon: -73.97,
};
const geosearch = {
  features: [
    {
      geometry: { coordinates: [building.lon, building.lat] },
      properties: {
        label: building.address,
        borough: building.borough,
        housenumber: "260",
        street: "Ocean Parkway",
        postalcode: "11218",
        addendum: { pad: { bbl: building.bbl, bin: building.bin } },
      },
    },
  ],
};

const realFetch = globalThis.fetch;
type Upstream = (url: URL) => Response | Promise<Response>;

/** Stubs fetch for city hosts only; requests to the local test server pass through. */
function stubCity(handler: Upstream) {
  const calls: URL[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.hostname === "127.0.0.1") return realFetch(input, init);
    calls.push(url);
    return handler(url);
  });
  return calls;
}

let backend = memoryBackend();
let base = "";
let close = () => {};

beforeEach(async () => {
  resetNycCache();
  backend = memoryBackend();
  const app = express();
  app.use("/api", createBuildingRouter({ listReports: (bbl) => listReports(backend, bbl) }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  close = () => {
    server.closeAllConnections();
    server.close();
  };
});

afterEach(() => {
  close();
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

function lookup(address?: string) {
  const url = new URL(`${base}/api/building`);
  if (address !== undefined) url.searchParams.set("address", address);
  return realFetch(url);
}

describe("GET /api/building", () => {
  it("empty and oversized addresses return 400 without fetching city data", async () => {
    const calls = stubCity(() => {
      throw new Error("Unexpected city request");
    });
    for (const address of [undefined, "  ", "1 ".repeat(101)]) {
      const response = await lookup(address);
      expect(response.status).toBe(400);
      expect(typeof (await response.json()).error).toBe("string");
    }
    expect(calls).toHaveLength(0);
  });

  it("geocoder fallback results must match the street, number, borough and ZIP", async () => {
    const calls = stubCity(() => Response.json(geosearch));
    for (const address of [
      "260 Different Parkway, Brooklyn",
      "261 Ocean Parkway, Brooklyn",
      "260 Ocean Parkway, Queens",
      "260 Ocean Parkway, Brooklyn, NY 11219",
    ]) {
      expect((await lookup(address)).status, address).toBe(404);
    }
    expect(calls.map((u) => u.hostname)).toEqual(Array(4).fill("geosearch.planninglabs.nyc"));
  });

  it("building history includes a new report immediately, even with cached city records", async () => {
    const calls = stubCity((url) => {
      if (url.hostname === "geosearch.planninglabs.nyc") return Response.json(geosearch);
      if (url.pathname.endsWith("/erm2-nwe9.json")) {
        return Response.json([{ unique_key: "1", created_date: "2025-01-03", complaint_type: "WATER LEAK" }]);
      }
      expect(url.pathname.endsWith("/wvxf-dwi5.json")).toBe(true);
      return Response.json([
        { violationid: "11", inspectiondate: "2025-01-04", novdescription: "Abate visible mold.", violationstatus: "Open", class: "B" },
      ]);
    });

    const address = " 260  Ocean Pkwy, Brooklyn, NY 11218 ";
    const initial = await lookup(address);
    expect(initial.status).toBe(200);
    expect(initial.headers.get("Cache-Control")).toBe("no-store");
    const before = (await initial.json()) as BuildingResponse;
    expect(before.building).toEqual(building);
    expect(before.timeline.map(({ source }) => source)).toEqual(["hpd", "311"]);

    const note = "Observed water coming through the ceiling.";
    await addReport(backend, { bbl: building.bbl, categories: ["mold_leak"], note });
    await addReport(backend, { bbl: "2028230046", categories: ["pests"], note: "Another building" });

    const refreshed = await lookup(address);
    expect(refreshed.status).toBe(200);
    const after = (await refreshed.json()) as BuildingResponse;
    const mold = after.categories.find(({ category }) => category === "mold_leak")!;
    expect(mold.city).toEqual(before.categories.find(({ category }) => category === "mold_leak")!.city);
    expect(mold.tenant_reports.count).toBe(1);
    expect(after.timeline.filter(({ source }) => source === "tenant").map(({ category, text }) => ({ category, text }))).toEqual([
      { category: "mold_leak", text: note },
    ]);
    expect(calls).toHaveLength(3);
  });

  it("an upstream outage on a cold lookup returns 503 instead of empty history", async () => {
    const calls = stubCity(() => new Response(null, { status: 503 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await lookup("777 Broadway, Brooklyn");
    expect(response.status).toBe(503);
    expect(typeof (await response.json()).error).toBe("string");
    expect(calls).toHaveLength(2);
  });

  it("a matched building with no reports or city records returns empty history", async () => {
    const bbl = "3053570006";
    const feature = {
      ...geosearch.features[0],
      properties: { ...geosearch.features[0].properties, label: "262 Ocean Parkway, Brooklyn, NY, USA", housenumber: "262", addendum: { pad: { bbl } } },
    };
    stubCity((url) => Response.json(url.hostname === "geosearch.planninglabs.nyc" ? { features: [feature] } : []));
    const response = await lookup("262 Ocean Parkway, Brooklyn");
    expect(response.status).toBe(200);
    const history = (await response.json()) as BuildingResponse;
    expect(history.building.bbl).toBe(bbl);
    expect(history.timeline).toEqual([]);
    expect(history.categories).toHaveLength(8);
    expect(
      history.categories.every(
        ({ city, tenant_reports }: CategoryHistory) => city.complaints_2y === 0 && city.open_violations === 0 && tenant_reports.count === 0,
      ),
    ).toBe(true);
  });

  it("MOCK_NYC=1 serves the recorded demo building with no network", async () => {
    vi.stubEnv("MOCK_NYC", "1");
    const calls = stubCity(() => {
      throw new Error("Unexpected city request");
    });
    const response = await lookup("350 W 42nd St, New York, NY");
    expect(response.status).toBe(200);
    const history = (await response.json()) as BuildingResponse;
    expect(history.building.bbl).toMatch(/^[1-5]\d{9}$/);
    expect(history.timeline.length).toBeGreaterThan(0);
    expect(calls).toHaveLength(0);
  });
});

describe("buildHistory", () => {
  it("city counts use the NYC two-year cutoff and distinguish lead hazards and closed violations", () => {
    const history = buildHistory(
      building,
      {
        complaints: [
          { unique_key: "1", created_date: "2024-12-04", complaint_type: "HEAT/HOT WATER" },
          { unique_key: "2", created_date: "2024-12-05", complaint_type: "Heat/Hot Water" },
          { unique_key: "3", created_date: "2026-12-04", complaint_type: "HEAT/HOT WATER" },
          { unique_key: "4", created_date: "2026-12-04", complaint_type: "Paint/Plaster" },
          { unique_key: "5", created_date: "2026-12-04", complaint_type: "Unsanitary Condition", descriptor: "Pests" },
        ],
        violations: [
          { violationid: "1", novissueddate: "2020-01-01", novdescription: "Repair boiler", violationstatus: "Open" },
          { violationid: "2", inspectiondate: "2026-12-04", novdescription: "Repair boiler", violationstatus: "Close" },
          { violationid: "3", inspectiondate: "2026-12-04", novdescription: "Abate lead paint", violationstatus: "Open" },
        ],
      },
      [{ bbl: building.bbl, categories: ["heat_hot_water"], created_at: "2026-12-05T02:00:00.000Z" }],
      new Date("2026-12-05T15:00:00.000Z"),
    );

    const categories = new Map(history.categories.map((summary) => [summary.category, summary]));
    expect(categories.get("heat_hot_water")).toEqual({
      category: "heat_hot_water",
      city: { complaints_2y: 2, open_violations: 1, last_date: "2026-12-04" },
      tenant_reports: { count: 1, last_date: "2026-12-04" },
    });
    expect(categories.get("lead_paint")!.city.complaints_2y).toBe(0);
    expect(categories.get("lead_paint")!.city.open_violations).toBe(1);
    expect(categories.get("other")!.city.complaints_2y).toBe(1);
    expect(categories.get("pests")!.city.complaints_2y).toBe(1);
    expect(history.timeline[0].source).toBe("tenant");
    expect(history.timeline.at(-1)!.date).toBe("2020-01-01");
  });

  it("a leap-day lookup includes February 28 at the two-year boundary", () => {
    const history = buildHistory(
      building,
      { complaints: [{ unique_key: "1", created_date: "2022-02-28", complaint_type: "Heat/Hot Water" }], violations: [] },
      [],
      new Date("2024-02-29T15:00:00.000Z"),
    );
    expect(history.categories.find(({ category }) => category === "heat_hot_water")?.city.complaints_2y).toBe(1);
  });
});

describe("getCityRecords", () => {
  beforeEach(() => resetNycCache());

  it("pages through 311 and HPD records and matches older HPD rows by borough, block and lot", async () => {
    const queries: Record<"311" | "hpd", string[]> = { "311": [], hpd: [] };
    const pageSize = 250;
    stubCity((url) => {
      const isComplaint = url.pathname.endsWith("/erm2-nwe9.json");
      const id = isComplaint ? "unique_key" : "violationid";
      const where = url.searchParams.get("$where")!;
      const sourceQueries = queries[isComplaint ? "311" : "hpd"];
      sourceQueries.push(where);
      if (!where.includes(`${id} >`)) {
        return Response.json(Array.from({ length: pageSize }, (_, index) => ({ [id]: String(1000 + index) })));
      }
      if (!isComplaint && sourceQueries.length === 2) return new Response(null, { status: 503 });
      return Response.json([{ [id]: "1250" }]);
    });

    const records = await getCityRecords("2028230046");
    expect(records.complaints).toHaveLength(251);
    expect(records.violations).toHaveLength(251);
    expect(queries["311"][0]).toMatch(/agency = 'HPD' AND bbl = '2028230046'/);
    expect(queries["311"][1]).toMatch(/unique_key > '1249'$/);
    expect(queries.hpd[0]).toMatch(/\(bbl IS NULL OR bbl = ''\) AND boroid = 2 AND block = 2823 AND lot = 46/);
    expect(queries.hpd[1]).toMatch(/violationid > 1249$/);
    expect(queries.hpd[2]).toBe(queries.hpd[1]);
  });

  it("shares a lookup, serves stale data during an outage, and expires it", async () => {
    let now = Date.parse("2026-12-05T15:00:00Z");
    let serviceAvailable = true;
    vi.spyOn(Date, "now").mockImplementation(() => now);
    const calls = stubCity((url) =>
      serviceAvailable || url.pathname.endsWith("/erm2-nwe9.json") ? Response.json([]) : new Response(null, { status: 503 }),
    );

    const bbl = "4098030024";
    const [initial, concurrent] = await Promise.all([getCityRecords(bbl), getCityRecords(bbl)]);
    expect(initial).toBe(concurrent);
    expect(calls).toHaveLength(2);

    serviceAvailable = false;
    now += 16 * 60 * 1000;
    expect(await getCityRecords(bbl)).toBe(initial);
    expect(calls.length).toBeGreaterThan(2);
    now += 24 * 60 * 60 * 1000;
    await expect(getCityRecords(bbl)).rejects.toThrow(/returned HTTP 503/);
  });
});
