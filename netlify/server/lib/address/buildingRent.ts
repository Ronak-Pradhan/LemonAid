import { validMonthlyRent } from "./quality.ts";

export type BuildingRental = {
  unit: string;
  bedrooms: number;
  bathrooms: number | null;
  monthlyUsd: number;
  netEffectiveUsd: number | null;
  squareFeet: number | null;
  sourceUrl: string;
};
export type BuildingRent = {
  buildingName: string;
  checkedAt: string;
  sourceUrl: string;
  units: BuildingRental[];
};

export function canonicalStreet(value: string) {
  return value.split(",")[0].toLowerCase().replace(/[^a-z0-9-]+/g, " ").trim()
    .replace(/\b(street|avenue|place|road|parkway|boulevard|drive|lane|court|terrace)\b/g, word => ({
      street: "st", avenue: "ave", place: "pl", road: "rd", parkway: "pkwy",
      boulevard: "blvd", drive: "dr", lane: "ln", court: "ct", terrace: "ter",
    } as Record<string, string>)[word] ?? word)
    .replace(/\bav\b/g, "ave").replace(/\b(\d+)(st|nd|rd|th)\b/g, "$1");
}

export function validateBuildingRent(
  data: Record<string, unknown>, street: string, borough: string,
  zip: string | null, sourceUrl: string, checkedAt: string,
): BuildingRent | null {
  const same = (a: unknown, b: string) => typeof a === "string" && a.trim().toLowerCase() === b.trim().toLowerCase();
  const matchesStreet = (a: unknown) => typeof a === "string" && canonicalStreet(a) === canonicalStreet(street);
  if (!matchesStreet(data.street) || !same(data.borough, borough) ||
      (zip && data.zip !== zip) || !Array.isArray(data.units)) return null;
  const units = new Map<string, BuildingRental>();
  for (const row of data.units.slice(0, 100)) {
    if (!row || typeof row !== "object" || (row.street && !matchesStreet(row.street)) || row.available !== true ||
        typeof row.unit !== "string" || !/^[a-z0-9][a-z0-9 -]{0,19}$/i.test(row.unit.trim().replace(/^#\s*/, "")) ||
        !/\d/.test(row.unit) || !Number.isInteger(row.bedrooms) || row.bedrooms < 0 || row.bedrooms > 8 ||
        !validMonthlyRent(row.monthlyUsd)) continue;
    const unit = row.unit.trim().replace(/^#\s*/, "").toUpperCase();
    const key = unit.replace(/[^A-Z0-9]/g, "");
    if (units.has(key)) continue;
    units.set(key, { unit, bedrooms: row.bedrooms, monthlyUsd: row.monthlyUsd,
      bathrooms: typeof row.bathrooms === "number" && row.bathrooms > 0 && row.bathrooms <= 10 ? row.bathrooms : null,
      netEffectiveUsd: validMonthlyRent(row.netEffectiveUsd) && row.netEffectiveUsd <= row.monthlyUsd ? row.netEffectiveUsd : null,
      squareFeet: typeof row.squareFeet === "number" && Number.isFinite(row.squareFeet) && row.squareFeet >= 100 && row.squareFeet <= 30000 ? row.squareFeet : null,
      sourceUrl });
  }
  if (!units.size) return null;
  return { buildingName: typeof data.buildingName === "string" ? data.buildingName.trim().slice(0,120) : "",
    checkedAt, sourceUrl, units: [...units.values()].sort((a,b) => a.bedrooms-b.bedrooms || a.monthlyUsd-b.monthlyUsd) };
}
