// S2 data: GET /api/address?q=<NYC street address or listing URL> -> AddressReport.
import { Router } from "express";
import type { AddressReport, ApiError, TenantReport } from "../../../shared/contract.ts";
import { buildAddressReport, looksLikeUrl, type AddressSources } from "../lib/address/report.ts";
import { realSources } from "../lib/address/sources.ts";
import { cleanAddress } from "../lib/nyc/nyc.ts";
import { getStore, type Backend } from "../lib/store.ts";
import { listReports } from "./report.ts";

export type AddressDeps = { sources: (q: string) => AddressSources };

export function createAddressRouter(deps: AddressDeps): Router {
  const router = Router();
  router.get("/address", async (req, res) => {
    const raw = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const q = looksLikeUrl(raw) ? (raw.length <= 500 ? raw : "") : cleanAddress(raw);
    if (!q) {
      res.status(400).json({ error: "Enter an NYC street address or paste a listing link." } satisfies ApiError);
      return;
    }
    try {
      const report = await buildAddressReport(q, deps.sources(q));
      if (!report) {
        const error = looksLikeUrl(q)
          ? "We couldn't find an NYC address on that listing. Type the address instead."
          : "No NYC building found for that address. Check the house number, street and borough.";
        res.status(404).json({ error } satisfies ApiError);
        return;
      }
      res.set("Cache-Control", "no-store").json(report satisfies AddressReport);
    } catch (error) {
      console.error("Address report unavailable", error);
      res.status(503).json({ error: "City records are not answering right now. Try again in a minute." } satisfies ApiError);
    }
  });
  return router;
}

const backend = async (): Promise<Backend> => (await getStore()).backend;
const reportsFor = async (bbl: string): Promise<TenantReport[]> => listReports(await backend(), bbl);

export const router = createAddressRouter({
  sources: (q) => realSources({ backend, listReports: reportsFor }, looksLikeUrl(q) ? q : undefined),
});
