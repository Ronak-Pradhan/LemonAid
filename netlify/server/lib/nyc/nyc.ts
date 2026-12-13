import type { BuildingInfo } from "../../../../shared/contract.ts";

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
  closed_date?: string;
  status?: string;
  complaint_type?: string;
  descriptor?: string;
  descriptor_2?: string;
};

export type Violation = {
  violationid: string;
  inspectiondate?: string;
  novissueddate?: string;
  currentstatusdate?: string;
  novdescription?: string;
  violationstatus?: string;
  class?: string;
};

const geosearchUrl = "https://geosearch.planninglabs.nyc/v2/search";
const openDataUrl = "https://data.cityofnewyork.us/resource/";
const cacheSeconds = 15 * 60;
const pageSize = 1000;
const maxCacheEntries = 32;
const staleCacheMs = 24 * 60 * 60 * 1000;

function cacheCityLookup<T>(load: (key: string) => Promise<T>) {
  const cache = new Map<string, { value: Promise<T>; refreshAt: number; expiresAt: number }>();

  return (key: string): Promise<T> => {
    const previous = cache.get(key);
    if (previous && Date.now() < previous.refreshAt) return previous.value;

    // Keep warm city data even when a browser asks Next.js to bypass its fetch cache.
    const value = load(key).then((data) => {
      const now = Date.now();
      entry.refreshAt = now + cacheSeconds * 1000;
      entry.expiresAt = now + staleCacheMs;
      return data;
    }).catch((error) => {
      const now = Date.now();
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

async function fetchNYC<T>(url: URL): Promise<T> {
  // A cached city response can be revalidated independently of tenant reports.
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(url, {
        signal: AbortSignal.timeout(14_000),
      });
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

const streetWords = new Map(Object.entries({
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
}));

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

async function lookupBuilding(address: string): Promise<BuildingInfo | null> {
  const parts = address.match(/^(\d+[a-z]?(?:-\d+[a-z]?)?(?:\s+1\/2)?)\s+(.+)$/i);
  if (!parts) return null;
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
      !properties?.housenumber || !properties.street || !properties.label ||
      !properties.borough || !pad?.bbl || !/^[1-5]\d{9}$/.test(pad.bbl) ||
      !coordinates || !coordinates.every(Number.isFinite) || coordinates.length !== 2
    ) continue;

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
      bbl: pad.bbl,
      ...(pad.bin ? { bin: pad.bin } : {}),
      address: properties.label,
      borough: properties.borough,
      lat,
      lon,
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

    const started = Date.now();
    console.log("[NYC] Fetching dataset", dataset, { after });
    const page = await fetchNYC<Row[]>(url);
    console.log("[NYC] Dataset response", {
      dataset,
      records: page.length,
      ms: Date.now() - started
    });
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

async function loadCityRecords(bbl: string) {
  if (!/^[1-5]\d{9}$/.test(bbl)) throw new Error("Invalid NYC BBL");

  const boro = bbl[0];
  const block = Number(bbl.slice(1, 6));
  const lot = Number(bbl.slice(6));
  const [complaints, violations] = await Promise.all([
    getRecords<"unique_key", Complaint>(
      "erm2-nwe9",
      `agency = 'HPD' AND bbl = '${bbl}'`,
      "unique_key",
      "created_date,closed_date,status,complaint_type,descriptor,descriptor_2",
    ),
    getRecords<"violationid", Violation>(
      "wvxf-dwi5",
      `bbl = '${bbl}' OR ((bbl IS NULL OR bbl = '') AND boroid = ${boro} AND block = ${block} AND lot = ${lot})`,
      "violationid",
      "inspectiondate,novissueddate,currentstatusdate,novdescription,violationstatus,class",
      true,
    ),
  ]);
  console.log("[NYC] Building history", {
    bbl,
    complaints: complaints.length,
    violations: violations.length
  });
  return { complaints, violations };
}

export const findBuilding = cacheCityLookup(lookupBuilding);
export const getCityRecords = cacheCityLookup(loadCityRecords);
