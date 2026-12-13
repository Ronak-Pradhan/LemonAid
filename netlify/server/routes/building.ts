// E4 + E5: GET /api/building?address= -> BuildingResponse (city records and tenant reports).
import { Router } from "express";
import type { ApiError, BuildingResponse, TenantReport } from "../../../shared/contract.ts";
import { buildHistory } from "../lib/nyc/building.ts";
import { cleanAddress, getCityRecords, lookupBuilding } from "../lib/nyc/nyc.ts";
import { getStore } from "../lib/store.ts";
import { listReports } from "./report.ts";

export type BuildingDeps = { listReports: (bbl: string) => Promise<TenantReport[]> };

export function createBuildingRouter(deps: BuildingDeps): Router {
  const router = Router();
  router.get("/building", async (req, res) => {
    const address = cleanAddress(req.query.address);
    if (!address) {
      res.status(400).json({ error: "Enter a valid NYC street address." } satisfies ApiError);
      return;
    }
    try {
      const building = await lookupBuilding(address);
      if (!building) {
        res.status(404).json({ error: "No NYC building found for that address." } satisfies ApiError);
        return;
      }
      const [cityRecords, reports] = await Promise.all([getCityRecords(building.bbl), deps.listReports(building.bbl)]);
      res.set("Cache-Control", "no-store").json(buildHistory(building, cityRecords, reports) satisfies BuildingResponse);
    } catch (error) {
      console.error("Building history unavailable", error);
      res.status(503).json({ error: "Building history is temporarily unavailable." } satisfies ApiError);
    }
  });
  return router;
}

export const router = createBuildingRouter({
  listReports: async (bbl) => listReports((await getStore()).backend, bbl),
});
