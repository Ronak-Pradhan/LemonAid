// NYC GeoSearch and NYC Open Data (311 complaints, HPD violations). Public APIs, no key.
// Ported from LemonAid 1 (lib/data/nyc.ts). MOCK_NYC=1 serves the recorded demo building
// from fixtures/nyc/ so the app works offline.
import type { BuildingInfo } from "../../../../shared/contract.ts";
import { fixture } from "../mock.ts";

type GeosearchResponse = {
  features: {
    geometry?: { coordinates?: [number, number] };
    properties?: {
      label?: string;
      borough?: string;
      housenumber?: string;
      street?: string;
      postalcode?: string;
      addendum?: { pad?: { bbl?: string; bin?: string } };
    };
  }[];
};

export type Complaint = {
  unique_key: string;
  created_date?: string;
  complaint_type?: string;
  descriptor?: string;
  descriptor_2?: string;
};

export type Violation = {
  violationid: string;
  inspectiondate?: string;
  novissueddate?: string;
  novdescription?: string;
  violationstatus?: string;
  class?: string;
};

export type CityRecords = { complaints: Complaint[]; violations: Violation[] };

/** A geocoded building plus its ZIP (used for neighborhood queries, not part of the contract). */
export type Located = { building: BuildingInfo; zip?: string };

const geosearchUrl = "https://geosearch.planninglabs.nyc/v2/search";
export const openDataUrl = "https://data.cityofnewyork.us/resource/";
const cacheSeconds = 15 * 60;
const pageSize = 250;
const maxCacheEntries = 32;
const staleCacheMs = 24 * 60 * 60 * 1000;

export const BBL = /^[1-5]\d{9}$/;

export const nycMock = () => process.env.MOCK_NYC === "1";

const caches: Map<string, unknown>[] = [];

/** Clears every lookup cache (tests). */
export function resetNycCache() {
  for (const c of caches) c.clear();
}

/** Wraps a keyed city lookup: shares in-flight calls, caches 15 min, serves stale data up to a day during outages. */
export function cacheCityLookup<T>(load: (key: string) => Promise<T>) {
  const cache = new Map<string, { value: Promise<T>; refreshAt: number; expiresAt: number }>();
  caches.push(cache);

  return (key: string): Promise<T> => {
    const previous = cache.get(key);
    if (previous && Date.now() < previous.refreshAt) return previous.value;

    const value = load(key)
      .then((data) => {
        const now = Date.now();
        entry.refreshAt = now + cacheSeconds * 1000;
        entry.expiresAt = now + staleCacheMs;
        return data;
      })
      .catch((error) => {
        const now = Date.now();
        // Serve the last good answer during an outage, for up to a day.
        if (previous && now < previous.expiresAt) {
          entry.expiresAt = previous.expiresAt;
          entry.refreshAt = Math.min(now + 30_000, entry.expiresAt);
          return previous.value;
        }
        if (cache.get(key) === entry) cache.delete(key);
        throw error;
      });

    const entry = { value, refreshAt: Infinity, expiresAt: 0 };
    if (!previous && cache.size === maxCacheEntries) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey !== undefined) cache.delete(oldestKey);
    }
    cache.set(key, entry);
    return value;
  };
}

/** GET JSON from a city API: 6 s timeout, one retry on network errors, 429 and 5xx. */
export async function fetchNYC<T>(url: URL, timeoutMs = 6_000): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    } catch (error) {
      if (attempt === 0) continue;
      throw error;
    }

    if (response.ok) return response.json() as Promise<T>;
    await response.body?.cancel();

    if (attempt === 0 && (response.status === 429 || response.status >= 500)) continue;
    throw new Error(`${url.hostname} returned HTTP ${response.status}`);
  }
}

const streetWords = new Map(
  Object.entries({
    avenue: "ave",
    boulevard: "blvd",
    con: "concourse",
    court: "ct",
    drive: "dr",
    east: "e",
    highway: "hwy",
    lane: "ln",
    north: "n",
    parkway: "pkwy",
    place: "pl",
    road: "rd",
    south: "s",
    street: "st",
    terrace: "ter",
    west: "w",
    first: "1",
    second: "2",
    third: "3",
    fourth: "4",
    fifth: "5",
    sixth: "6",
    seventh: "7",
    eighth: "8",
    ninth: "9",
    tenth: "10",
  }),
);

function normalizeStreet(value: string) {
  return value
    .toLowerCase()
    .replace(/[’']/g, "")
    .replace(/\bavenue of the americas\b/g, "6 ave")
    .replace(/\bbway\b/g, "broadway")
    .replace(/\b(\d+)(?:st|nd|rd|th)\b/g, "$1")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((word) => streetWords.get(word) ?? word)
    .join(" ");
}

function normalizeHouseNumber(value: string) {
  return value.toLowerCase().replace(/[-\s]/g, "").replace(/^0+(?=\d)/, "");
}

/** Trims, collapses spaces and swaps long dashes for a hyphen. Returns "" when unusable. */
export function cleanAddress(raw: unknown): string {
  if (typeof raw !== "string") return "";
  const address = raw
    .trim()
    .replace(/\s+/g, " ")
    .replace(/[\u2013\u2014]/g, "-");
  return address.length > 200 ? "" : address;
}

async function locateUncached(address: string): Promise<Located | null> {
  const parts = address.match(/^(\d+[a-z]?(?:-\d+[a-z]?)?(?:\s+1\/2)?)\s+(.+)$/i);
  if (!parts) return null;
  if (nycMock()) return fixture<Located>("nyc/building.json");
  const [, house, remainder] = parts;
  const input = normalizeStreet(remainder);

  const url = new URL(geosearchUrl);
  url.search = new URLSearchParams({ text: address, size: "5" }).toString();
  const { features } = await fetchNYC<GeosearchResponse>(url);
  if (!Array.isArray(features)) throw new Error("Unexpected response from NYC Geosearch");

  for (const { properties, geometry } of features) {
    const pad = properties?.addendum?.pad;
    const coordinates = geometry?.coordinates;
    if (
      !properties?.housenumber ||
      !properties.street ||
      !properties.label ||
      !properties.borough ||
      !pad?.bbl ||
      !BBL.test(pad.bbl) ||
      !coordinates ||
      !coordinates.every(Number.isFinite) ||
      coordinates.length !== 2
    )
      continue;

    // Geosearch can return nearby but unrelated addresses as fallback matches.
    const street = normalizeStreet(properties.street);
    if (normalizeHouseNumber(house) !== normalizeHouseNumber(properties.housenumber)) continue;
    if (input !== street && !input.startsWith(`${street} `)) continue;

    const suffix = input.slice(street.length);
    const borough = suffix.match(/\b(manhattan|bronx|brooklyn|queens|staten island)\b/)?.[1];
    const zip = suffix.match(/\b\d{5}\b/)?.[0];
    if (borough && borough !== properties.borough.toLowerCase()) continue;
    if (zip && zip !== properties.postalcode) continue;

    const [lon, lat] = coordinates;
    return {
      building: {
        bbl: pad.bbl,
        ...(pad.bin ? { bin: pad.bin } : {}),
        address: properties.label,
        borough: properties.borough,
        lat,
        lon,
      },
      ...(properties.postalcode ? { zip: properties.postalcode } : {}),
    };
  }
  return null;
}

async function getRecords<Id extends string, Row extends Record<Id, string>>(
  dataset: string,
  where: string,
  id: Id,
  fields: string,
  numericId = false,
): Promise<Row[]> {
  const url = new URL(`${dataset}.json`, openDataUrl);
  const records: Row[] = [];
  let after: string | undefined;

  for (;;) {
    const cursor = after === undefined ? "" : ` AND ${id} > ${numericId ? after : `'${after}'`}`;
    url.search = new URLSearchParams({
      $select: `${id},${fields}`,
      $where: `(${where})${cursor}`,
      $order: `${id} ASC`,
      $limit: String(pageSize),
    }).toString();

    const page = await fetchNYC<Row[]>(url);
    if (!Array.isArray(page)) throw new Error(`Unexpected response from dataset ${dataset}`);
    records.push(...page);
    if (page.length < pageSize) return records;

    const lastId = page.at(-1)?.[id];
    if (!lastId || !/^\d+$/.test(lastId) || lastId === after) {
      throw new Error(`Cannot advance through dataset ${dataset}`);
    }
    after = lastId;
  }
}

async function loadCityRecords(bbl: string): Promise<CityRecords> {
  if (!BBL.test(bbl)) throw new Error("Invalid NYC BBL");
  if (nycMock()) return fixture<CityRecords>("nyc/city-records.json");

  const boro = bbl[0];
  const block = Number(bbl.slice(1, 6));
  const lot = Number(bbl.slice(6));
  const [complaints, violations] = await Promise.all([
    getRecords<"unique_key", Complaint>(
      "erm2-nwe9",
      `agency = 'HPD' AND bbl = '${bbl}'`,
      "unique_key",
      "created_date,complaint_type,descriptor,descriptor_2",
    ),
    getRecords<"violationid", Violation>(
      "wvxf-dwi5",
      `bbl = '${bbl}' OR ((bbl IS NULL OR bbl = '') AND boroid = ${boro} AND block = ${block} AND lot = ${lot})`,
      "violationid",
      "inspectiondate,novissueddate,novdescription,violationstatus,class",
      true,
    ),
  ]);
  return { complaints, violations };
}

/** Geocodes an NYC street address to a building and its ZIP (cached 15 min). */
export const locateBuilding = cacheCityLookup(locateUncached);

/** Geocodes an NYC street address to a building, or null when no building matches. Used by T12. */
export async function lookupBuilding(address: string): Promise<BuildingInfo | null> {
  return (await locateBuilding(address))?.building ?? null;
}

/** All HPD-agency 311 complaints and HPD violations for one tax lot (cached 15 min). */
export const getCityRecords = cacheCityLookup(loadCityRecords);
