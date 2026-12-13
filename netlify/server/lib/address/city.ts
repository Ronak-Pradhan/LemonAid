import type { BuildingInfo } from "../../../../shared/contract.ts";
import { datasetUrl } from "../nyc/client.ts";

async function rows<T>(dataset: string, params: Record<string, string>, signal: AbortSignal): Promise<T[]> {
  const res = await fetch(datasetUrl(dataset, params), { signal });
  if (!res.ok) throw new Error("City data unavailable");
  return res.json();
}

export async function nearbyViolations({ lat, lon, bbl }: BuildingInfo, signal: AbortSignal) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || !/^[1-5]\d{9}$/.test(bbl)) return [];
  const result = await rows<{ latitude: string; longitude: string; open: string }>("wvxf-dwi5", {
    $select: "buildingid,latitude,longitude,count(*) as open",
    $where: [
      "violationstatus='Open'", "bbl!='" + bbl + "'",
      // HPD stores NYC coordinates as text. Negative longitudes sort in reverse numeric order.
      "latitude between '" + (lat - 0.0045).toFixed(6) + "' and '" + (lat + 0.0045).toFixed(6) + "'",
      "longitude between '" + (lon + 0.006).toFixed(6) + "' and '" + (lon - 0.006).toFixed(6) + "'",
    ].join(" AND "),
    $group: "buildingid,latitude,longitude", $order: "open DESC,buildingid", $limit: "60",
  }, signal);
  return result.flatMap(row => {
    const point = { lat: Number(row.latitude), lon: Number(row.longitude), open: Number(row.open) };
    return Math.abs(point.lat - lat) <= 0.0045 && Math.abs(point.lon - lon) <= 0.006 &&
      Number.isSafeInteger(point.open) && point.open > 0 ? [point] : [];
  });
}

export async function buildingZip(building: BuildingInfo, signal: AbortSignal) {
  const zip = building.address.match(/\b(\d{5})(?:-\d{4})?\s*(?:,\s*(?:USA|US))?$/i)?.[1];
  if (zip) return zip;
  const result = await rows<{ zipcode: string }>("64uk-42ks", {
    bbl: building.bbl, $select: "zipcode", $limit: "1",
  }, signal);
  return /^\d{5}$/.test(result[0]?.zipcode) ? result[0].zipcode : null;
}

// "Demo, L.L.C." and "DEMO LLC" are the same party; so are "The Orion Owner Corp." and "ORION OWNER CORP".
const COMPANY_WORDS = /\b(LLC|L L C|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|LP|L P|THE)\b/g;
export function normalizeParty(value: string) {
  return value.toUpperCase().replace(/[^A-Z0-9]+/g, " ").replace(COMPANY_WORDS, " ").replace(/\s+/g, "");
}

/** Grantees on the latest full deed for the tax lot (ACRIS), or null when ACRIS can't say. */
export async function deedGrantees(bbl: string, signal: AbortSignal): Promise<string[] | null> {
  if (!/^[1-4]\d{9}$/.test(bbl)) return null; // ACRIS covers four boroughs.
  const legals = await rows<{ document_id: string }>("8h5j-fqxa", {
    borough: bbl[0], block: String(Number(bbl.slice(1, 6))), lot: String(Number(bbl.slice(6))),
    $select: "distinct document_id", $limit: "301",
  }, signal);
  if (!legals.length || legals.length > 300 || legals.some(row => !/^[A-Z0-9_]+$/i.test(row.document_id))) return null;
  const ids = legals.map(row => "'" + row.document_id + "'").join(",");
  const deeds = await rows<{ document_id: string; percent_trans?: string }>("bnx9-e6tj", {
    $select: "document_id,percent_trans", $where: "doc_type like 'DEED%' AND document_id in (" + ids + ")",
    $order: "recorded_datetime DESC,document_id DESC", $limit: "1",
  }, signal);
  // Older deeds often record 0 or nothing; only a partial share is unusable.
  const share = Number(deeds[0]?.percent_trans ?? 0);
  if (!deeds.length || (share > 0 && share < 100)) return null;
  const parties = await rows<{ name?: string }>("636b-3b5g", {
    document_id: deeds[0].document_id, party_type: "2", $select: "name",
  }, signal);
  const names = parties.map(row => row.name?.trim() ?? "").filter(Boolean);
  return names.length ? names : null;
}

/** Whether the lister is a grantee on the latest deed; null when it can't be checked. */
export async function matchesDeedOwner(bbl: string, lister: string, signal: AbortSignal) {
  const who = normalizeParty(lister);
  if (!who) return null;
  const grantees = await deedGrantees(bbl, signal);
  return grantees ? grantees.some(name => normalizeParty(name) === who) : null;
}
