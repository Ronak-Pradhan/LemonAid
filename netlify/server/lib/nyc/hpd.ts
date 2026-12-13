import { calculateCityRepairStats } from "../address/cityRepairStats.ts";
import { getCityRecords } from "./nyc.ts";
import { buildHistory } from "./building.ts";
import { getStore } from "../store.ts";
import { listReports } from "../../routes/report.ts";

export async function buildingHistory(bbl: string) {
  const [records, reports] = await Promise.all([
    getCityRecords(bbl), getStore().then(store => listReports(store.backend, bbl)),
  ]);
  const { categories, timeline } = buildHistory({ bbl, address: "", borough: "", lat: 0, lon: 0 }, records, reports);
  return {
    categories,
    timeline,
    cityRepairStats: calculateCityRepairStats(
      records.complaints,
      records.violations
    )
  };
}
