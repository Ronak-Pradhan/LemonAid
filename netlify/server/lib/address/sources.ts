// The real sources behind GET /api/address. NYC data (GeoSearch, 311, HPD, ACRIS) is public
// and needs no key. Rent, tenant quotes, listing pages and TinEye photo search go through
// String Web Access; with no STRING_API_KEY (or MOCK_STRING=1) they replay recorded fixtures
// from fixtures/address/ and the run log marks them "demo data". MOCK_NYC=1 replays the city
// fixtures in fixtures/nyc/.
import type { BuildingInfo, TenantReport } from "../../../../shared/contract.ts";
import { fixture, isMock } from "../mock.ts";
import { buildHistory } from "../nyc/building.ts";
import { cacheCityLookup, fetchNYC, getCityRecords, locateBuilding, nycMock, openDataUrl, type Located } from "../nyc/nyc.ts";
import type { Backend } from "../store.ts";
import { measuredRepairSpeed, median } from "./repairSpeed.ts";
import type { AddressSources, Listing, NearbyViolation, Quote, Rent } from "./report.ts";
import { stringFetch, stringSearch, type SearchResult } from "./stringWeb.ts";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Parsers (pure, tested)
// ---------------------------------------------------------------------------

const STRING_LINK_HOST = "request.usestring.ai";

/** Display host for a search result ("reddit.com"), even when the URL is a String redirect link. */
export function siteOf(url: string, fallback?: string): string {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    if (host !== STRING_LINK_HOST) return host;
  } catch {
    // fall through
  }
  const shown = fallback?.match(/(?:https?:\/\/)?(?:www\.)?([a-z0-9.-]+\.[a-z]{2,})/i)?.[1];
  return shown ?? "web";
}

const MONEY = /\$\s?(\d{1,2},?\d{3})(?!\d)/g;

/** Median asking rent from search results that mention the ZIP. Null when none quote a rent. */
export function parseRent(results: SearchResult[], zip: string): Rent | null {
  const values: number[] = [];
  const sources = new Set<string>();
  for (const r of results) {
    const text = `${r.title} ${r.snippet}`;
    if (!text.includes(zip) || !/\b(rent|asking)/i.test(text)) continue;
    for (const m of text.matchAll(MONEY)) {
      const usd = Number(m[1].replace(",", ""));
      if (usd >= 800 && usd <= 25_000) {
        values.push(usd);
        sources.add(r.url);
      }
    }
  }
  if (!values.length) return null;
  return { medianUsd: Math.round(median(values) / 25) * 25, sampleSize: values.length, sources: [...sources] };
}

const FIRST_PERSON = /\b(i|we|my|our|me|us)\b/i;
const MARKETING = /\b(for sale|for rent|mls|sq ?ft|amenities|offering plan|condos? for|listing|bedroom unit|doorman building offers)\b/i;

/** Tenant quotes from search snippets: first-person, not listing copy. Never more than three. */
export function parseQuotes(results: (SearchResult & { displayUrl?: string })[]): Quote[] {
  const quotes: Quote[] = [];
  for (const r of results) {
    const text = r.snippet
      .replace(/\s*Read more\s*$/i, "")
      .replace(/\s*\.\.\.\s*$/, "...")
      .trim();
    if (text.length < 40 || !FIRST_PERSON.test(text) || MARKETING.test(text)) continue;
    quotes.push({ text, sourceUrl: r.url, site: siteOf(r.url, r.displayUrl) });
    if (quotes.length === 3) break;
  }
  return quotes;
}

const STREET_TYPES = "Street|St|Avenue|Ave|Road|Rd|Place|Pl|Boulevard|Blvd|Parkway|Pkwy|Drive|Dr|Lane|Ln|Terrace|Ter|Court|Ct|Concourse";
const ADDRESS = new RegExp(
  `\\b(\\d{1,5}(?:-\\d{1,4})?\\s+(?:(?:[NSEW]\\.?|North|South|East|West)\\s+)?(?:[A-Za-z0-9.']+\\s+){0,4}?(?:${STREET_TYPES})\\b\\.?|\\d{1,5}\\s+Broadway)(?:,\\s*(?:New York|Manhattan|Brooklyn|Bronx|Queens|Staten Island))?`,
  "i",
);

/** Address, photos and lister name from a listing page rendered as Markdown. */
export function parseListing(markdown: string): Listing | null {
  const address = markdown.match(ADDRESS)?.[0]?.trim();
  if (!address) return null;
  const photoUrls = [...new Set([...markdown.matchAll(/!\[[^\]]*\]\((https?:\/\/[^)\s]+\.(?:jpe?g|png|webp)[^)\s]*)\)/gi)].map((m) => m[1]))].slice(0, 6);
  const lister = markdown.match(/(?:Listed by|Listing by|Listing agent|Presented by|Listed courtesy of)\s*:?\s*\**([A-Z][\w.&,' -]{2,60}?)\**(?:\n|$|\s{2,}|\|)/)?.[1]?.trim() ?? null;
  return { address, photoUrls, listerName: lister };
}

/** Pages where TinEye found a copy of the photo (other sites than the listing's own). */
export function parseTinEye(markdown: string, ownHost?: string): string[] {
  if (/\b0 results\b|no matches|found 0/i.test(markdown)) return [];
  const pages = new Set<string>();
  for (const m of markdown.matchAll(/\]\((https?:\/\/[^)\s]+)\)/g)) {
    const url = m[1];
    let host: string;
    try {
      host = new URL(url).hostname.replace(/^www\./, "");
    } catch {
      continue;
    }
    if (/tineye\.com$|idee\.com$/.test(host) || (ownHost && host.endsWith(ownHost))) continue;
    if (/\.(?:jpe?g|png|webp|gif|svg)(?:\?|$)/i.test(url)) continue;
    pages.add(url);
  }
  return [...pages].slice(0, 5);
}

const toRad = (d: number) => (d * Math.PI) / 180;
/** Metres between two points (haversine). */
export function distanceM(aLat: number, aLon: number, bLat: number, bLon: number): number {
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6_371_000 * Math.asin(Math.sqrt(h));
}

// ---------------------------------------------------------------------------
// City sources (public, no key)
// ---------------------------------------------------------------------------

const NEARBY_RADIUS_M = 400;

type NearbyRow = { bbl?: string; latitude?: string; longitude?: string; open?: string };

/** Open HPD violations per building in one ZIP (cached 15 min; cold Socrata queries take seconds). */
const openViolationsInZip = cacheCityLookup(async (zip: string): Promise<NearbyRow[]> => {
  const url = new URL("wvxf-dwi5.json", openDataUrl);
  url.search = new URLSearchParams({
    $select: "bbl,latitude,longitude,count(violationid) as open",
    $where: `violationstatus = 'Open' AND zip = '${zip.replace(/\D/g, "")}' AND latitude IS NOT NULL`,
    $group: "bbl,latitude,longitude",
    $order: "open DESC",
    $limit: "400",
  }).toString();
  return fetchNYC<NearbyRow[]>(url, 9_000);
});

/** Buildings within 400 m with open HPD violations (same ZIP), most open first. */
export async function nearbyOpenViolations({ building, zip }: Located): Promise<NearbyViolation[]> {
  let rows: NearbyRow[];
  if (nycMock()) rows = fixture<NearbyRow[]>("nyc/nearby.json");
  else if (!zip) return [];
  else rows = await openViolationsInZip(zip);
  const seen = new Set<string>();
  const out: NearbyViolation[] = [];
  for (const r of rows) {
    const lat = Number(r.latitude);
    const lon = Number(r.longitude);
    const open = Number(r.open);
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || !(open > 0)) continue;
    if (r.bbl === building.bbl || (r.bbl && seen.has(r.bbl))) continue;
    if (distanceM(building.lat, building.lon, lat, lon) > NEARBY_RADIUS_M) continue;
    if (r.bbl) seen.add(r.bbl);
    out.push({ lat, lon, open });
    if (out.length === 30) break;
  }
  return out;
}

/** Grantee on the most recent deed for the tax lot, from ACRIS (NYC Open Data). */
export async function acrisDeedOwner(building: BuildingInfo): Promise<string | null> {
  if (nycMock()) return fixture<Record<string, string>>("nyc/deed-owner.json")[building.bbl] ?? null;
  const borough = building.bbl[0];
  const block = Number(building.bbl.slice(1, 6));
  const lot = Number(building.bbl.slice(6));
  const legals = new URL("8h5j-fqxa.json", openDataUrl);
  legals.search = new URLSearchParams({
    $select: "document_id",
    $where: `borough = '${borough}' AND block = ${block} AND lot = ${lot}`,
    $limit: "300",
  }).toString();
  const ids = (await fetchNYC<{ document_id?: string }[]>(legals, 4_000)).map((r) => r.document_id).filter((id): id is string => !!id && /^[\w-]+$/.test(id));
  if (!ids.length) return null;

  const master = new URL("bnx9-e6tj.json", openDataUrl);
  master.search = new URLSearchParams({
    $select: "document_id,document_date",
    $where: `document_id in (${ids.map((id) => `'${id}'`).join(",")}) AND doc_type in ('DEED','DEEDO','DEED, RP')`,
    $order: "document_date DESC",
    $limit: "1",
  }).toString();
  const deed = (await fetchNYC<{ document_id?: string }[]>(master, 4_000))[0]?.document_id;
  if (!deed) return null;

  const parties = new URL("636b-3b5g.json", openDataUrl);
  parties.search = new URLSearchParams({ $select: "name", $where: `document_id = '${deed}' AND party_type = '2'`, $limit: "1" }).toString();
  return (await fetchNYC<{ name?: string }[]>(parties, 4_000))[0]?.name ?? null;
}

// ---------------------------------------------------------------------------
// String sources (real adapter, or recorded fixtures when mocked)
// ---------------------------------------------------------------------------

type Recorded<T> = { ms: number; value: T };

async function replay<T>(rec: Recorded<T>): Promise<T> {
  await sleep(Math.min(rec.ms, 1_800)); // recorded timing, so the run log reads like a real run
  return rec.value;
}

const streetLine = (b: BuildingInfo) => b.address.split(",")[0].trim();

export async function rentNearby({ building, zip }: Located): Promise<Rent | null> {
  if (isMock("string")) {
    const f = fixture<{ byZip: Record<string, Recorded<Rent>>; default: Recorded<Rent> }>("address/rent.json");
    return replay((zip && f.byZip[zip]) || f.default);
  }
  if (!zip) return null;
  const results = await stringSearch(`median asking rent apartments for rent ${zip} ${building.borough} NY`);
  return parseRent(results, zip);
}

export async function tenantQuotes(building: BuildingInfo): Promise<Quote[]> {
  if (isMock("string")) {
    const f = fixture<{ byBbl: Record<string, Recorded<Quote[]>>; default: Recorded<Quote[]> }>("address/quotes.json");
    return replay(f.byBbl[building.bbl] ?? f.default);
  }
  const results = await stringSearch(`"${streetLine(building)}" ${building.borough} apartment tenant reviews landlord`);
  return parseQuotes(results);
}

export async function listingFromUrl(url: string): Promise<Listing | null> {
  if (isMock("string")) return replay(fixture<Recorded<Listing>>("address/listing.json"));
  return parseListing(await stringFetch(url, { executeJS: true }));
}

export async function reusedPhotos(photoUrls: string[], listingUrl?: string): Promise<string[]> {
  if (isMock("string")) return replay(fixture<Recorded<string[]>>("address/photo-reuse.json"));
  const ownHost = listingUrl ? siteOf(listingUrl) : undefined;
  const pages = await Promise.all(
    photoUrls.slice(0, 3).map((photo) =>
      stringFetch(`https://tineye.com/search?url=${encodeURIComponent(photo)}`, { executeJS: true })
        .then((md) => parseTinEye(md, ownHost))
        .catch(() => [] as string[]),
    ),
  );
  return [...new Set(pages.flat())].slice(0, 5);
}

// ---------------------------------------------------------------------------

export type SourceDeps = { backend: () => Promise<Backend>; listReports: (bbl: string) => Promise<TenantReport[]> };

/** The production sources, wired to the store for tenant reports and confirmed repairs. */
export function realSources(deps: SourceDeps, listingUrl?: string): AddressSources {
  return {
    listing: listingFromUrl,
    locate: (address) => locateBuilding(address),
    city: async (building) => {
      const [records, reports] = await Promise.all([getCityRecords(building.bbl), deps.listReports(building.bbl)]);
      return buildHistory(building, records, reports);
    },
    repairSpeed: async (bbl) => measuredRepairSpeed(await deps.backend(), bbl),
    rent: rentNearby,
    quotes: tenantQuotes,
    nearby: nearbyOpenViolations,
    photoReuse: (urls) => reusedPhotos(urls, listingUrl),
    deedOwner: acrisDeedOwner,
    isDemo: (key) =>
      (["listing", "rent", "quotes", "photoReuse"].includes(key) && isMock("string")) ||
      (["locate", "city", "nearby", "deedOwner"].includes(key) && nycMock()),
  };
}
