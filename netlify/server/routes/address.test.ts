import { afterEach, describe, expect, it, vi } from "vitest";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import express from "express";
import type { AddressReport, LicensedPro } from "../../../shared/contract.ts";
import { buildHistory } from "../lib/nyc/building.ts";
import type { AddressSources } from "../lib/address/report.ts";
import { createAddressRouter } from "./address.ts";
import { router as prosRouter } from "./pros.ts";

const building = { bbl: "1010327501", address: "350 WEST 42 STREET, New York, NY, USA", borough: "Manhattan", lat: 40.758, lon: -73.992 };

const sources = (over: Partial<AddressSources> = {}): AddressSources => ({
  listing: async () => null,
  locate: async () => ({ building, zip: "10036" }),
  city: async (b) => buildHistory(b, { complaints: [], violations: [] }, []),
  repairSpeed: async () => ({ medianDays: 6, confirmedRepairs: 23, demo: true }),
  rent: async () => null,
  quotes: async () => [],
  nearby: async () => [],
  photoReuse: async () => [],
  deedOwner: async () => null,
  ...over,
});

async function withServer(s: AddressSources, fn: (base: string) => Promise<void>) {
  const app = express();
  app.use("/api", createAddressRouter({ sources: () => s }), prosRouter);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    await fn(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe("GET /api/address", () => {
  it("returns the AddressReport shape", async () => {
    await withServer(sources(), async (base) => {
      const res = await fetch(`${base}/api/address?q=${encodeURIComponent("350 W 42nd St, New York, NY")}`);
      expect(res.status).toBe(200);
      const r = (await res.json()) as AddressReport;
      expect(Object.keys(r).sort()).toEqual(["building", "city", "nearbyViolations", "quotes", "rent", "repairSpeed", "runLog", "scamFlags"]);
      expect(r.building.bbl).toBe("1010327501");
      expect(r.city.categories).toHaveLength(8);
    });
  });

  it("400 for an empty query, 404 when no building matches, 503 when geocoding is down", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(console, "warn").mockImplementation(() => {});
    await withServer(sources({ locate: async () => null }), async (base) => {
      expect((await fetch(`${base}/api/address?q=%20`)).status).toBe(400);
      expect((await fetch(`${base}/api/address?q=1%20Nowhere%20Lane`)).status).toBe(404);
    });
    await withServer(sources({ locate: async () => Promise.reject(new Error("down")) }), async (base) => {
      expect((await fetch(`${base}/api/address?q=350%20W%2042nd%20St`)).status).toBe(503);
    });
  });
});

describe("GET /api/pros", () => {
  it("validates trade and zip, and serves ACTIVE licenses (fixture with MOCK_NYC=1)", async () => {
    vi.stubEnv("MOCK_NYC", "1");
    await withServer(sources(), async (base) => {
      expect((await fetch(`${base}/api/pros?trade=wizard`)).status).toBe(400);
      expect((await fetch(`${base}/api/pros?trade=plumber&zip=abc`)).status).toBe(400);
      const res = await fetch(`${base}/api/pros?trade=plumber&zip=10036`);
      expect(res.status).toBe(200);
      const pros = (await res.json()) as LicensedPro[];
      expect(pros.length).toBeGreaterThan(0);
      expect(pros.every((p) => p.status === "ACTIVE" && p.license && p.name && p.verifyUrl.startsWith("https://"))).toBe(true);
    });
  });
});
