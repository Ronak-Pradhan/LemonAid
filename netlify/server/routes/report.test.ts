import { afterEach, describe, expect, it, vi } from "vitest";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import type { AddressInfo } from "node:net";
import path from "node:path";
import type { RightsResponse } from "../../../shared/contract.ts";
import { createApp } from "../app.ts";
import { memoryBackend } from "../lib/store.ts";
import { addReport, listReports } from "./report.ts";

async function withServer(fn: (base: string) => Promise<void>) {
  const server = createApp().listen(0, "127.0.0.1");
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  try {
    await fn(`http://127.0.0.1:${port}`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("report routes", () => {
  it("rejects image over 8 MB with 413 and a plain message", async () => {
    vi.stubEnv("MOCK_AI", "1");
    await withServer(async (base) => {
      const form = new FormData();
      form.append("image", new Blob([new Uint8Array(8 * 1024 * 1024 + 1)], { type: "image/jpeg" }), "big.jpg");
      form.append("lang", "en");
      const res = await fetch(`${base}/api/analyze-photo`, { method: "POST", body: form });
      expect(res.status).toBe(413);
      const body = (await res.json()) as { error: string };
      expect(body.error).toBe("That photo is too large (8 MB max). Try again; the app shrinks photos before sending.");
    });
  });

  it("rights returns es text for lang=es", async () => {
    const data = JSON.parse(readFileSync(path.resolve(import.meta.dirname, "../../../data/rights.json"), "utf8"));
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/rights`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ categories: ["mold_leak"], lang: "es" }),
      });
      expect(res.status).toBe(200);
      const { rights } = (await res.json()) as RightsResponse;
      expect(rights[0].category).toBe("mold_leak");
      expect(rights[0].rule).toBe(data.rights.mold_leak[0].rule.es);
      expect(rights[0].rule).not.toBe(data.rights.mold_leak[0].rule.en);
    });
  });

  it("analyze-photo returns the estimated mock in mock mode", async () => {
    vi.stubEnv("MOCK_AI", "1");
    await withServer(async (base) => {
      const form = new FormData();
      form.append("image", new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" }), "a.jpg");
      form.append("lang", "es");
      const res = await fetch(`${base}/api/analyze-photo`, { method: "POST", body: form });
      expect(res.status).toBe(200);
      const body = (await res.json()) as { estimated?: boolean; issues: unknown[] };
      expect(body.estimated).toBe(true);
      expect(body.issues.length).toBeGreaterThan(0);
    });
  });

  it("letter keeps the landlord copy in English and adds the Spanish copy", async () => {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/letter`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          address: "123 Demo St, Bronx, NY",
          unit: "4B",
          lang: "es",
          issues: [
            {
              category: "mold_leak",
              label: "Moho en el techo",
              severity: "high",
              evidence: "Manchas negras",
              confidence: 0.9,
              label_en: "Mold on the ceiling",
              evidence_en: "Black spots",
            },
          ],
        }),
      });
      const body = (await res.json()) as { letter_en: string; letter_translated?: string };
      expect(body.letter_en).toContain("1. Mold on the ceiling: Black spots");
      expect(body.letter_en).toContain("123 Demo St, Bronx, NY, Apartment 4B");
      expect(body.letter_translated).toContain("Moho en el techo");
    });
  });

  it("reports are listed per building, newest first", async () => {
    const backend = memoryBackend();
    const first = await addReport(backend, { bbl: "2033180001", categories: ["pests"] });
    await new Promise((r) => setTimeout(r, 5));
    const second = await addReport(backend, { bbl: "2033180001", categories: ["mold_leak"], note: "Leak" });
    await addReport(backend, { bbl: "1000010001", categories: ["plumbing"] });
    const got = await listReports(backend, "2033180001");
    expect(got.map((r) => r.id)).toEqual([second.id, first.id]);
  });

  it("rejects a report with a bad bbl", async () => {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/reports`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ bbl: "123", categories: ["pests"] }),
      });
      expect(res.status).toBe(400);
      const get = await fetch(`${base}/api/reports?bbl=abc`);
      expect(get.status).toBe(400);
    });
  });
});
