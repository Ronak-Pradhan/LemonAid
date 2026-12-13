// S2 data: GET /api/address -> AddressReport. Every source runs in parallel with its own
// timeout, inside one overall budget, so the report always comes back within 12 s;
// a source that fails or times out leaves an empty value and ok: false in the run log.
import type { AddressReport, BuildingInfo, BuildingResponse } from "../../../../shared/contract.ts";
import { buildHistory } from "../nyc/building.ts";
import type { Located } from "../nyc/nyc.ts";
import { seededRepairSpeed } from "./repairSpeed.ts";

export type RepairSpeed = AddressReport["repairSpeed"];
export type Rent = NonNullable<AddressReport["rent"]>;
export type Quote = AddressReport["quotes"][number];
export type NearbyViolation = AddressReport["nearbyViolations"][number];
export type Listing = { address: string; photoUrls: string[]; listerName: string | null };

/** Everything the report reads from the outside world. Real ones live in sources.ts. */
export type AddressSources = {
  listing(url: string): Promise<Listing | null>;
  locate(address: string): Promise<Located | null>;
  city(building: BuildingInfo): Promise<BuildingResponse>;
  repairSpeed(bbl: string): Promise<RepairSpeed>;
  rent(where: Located): Promise<Rent | null>;
  quotes(building: BuildingInfo): Promise<Quote[]>;
  nearby(where: Located): Promise<NearbyViolation[]>;
  photoReuse(photoUrls: string[]): Promise<string[]>;
  deedOwner(building: BuildingInfo): Promise<string | null>;
  /** True when a source replays recorded fixtures; the run log then says "demo data". */
  isDemo?(key: SourceKey): boolean;
};

/** Hard ceiling for the whole report (the plan's 12 s), with headroom for the response. */
export const REPORT_BUDGET_MS = 11_500;

/** Per-source timeouts. Each source also stops when the overall budget runs out. */
export const SOURCE_TIMEOUT_MS = {
  listing: 4_000,
  locate: 4_000,
  city: 9_500,
  repairSpeed: 3_000,
  rent: 8_000,
  quotes: 8_000,
  nearby: 9_500,
  photoReuse: 8_000,
  deedOwner: 9_500,
};

export const SITE = {
  listing: "Listing page (String)",
  locate: "NYC GeoSearch",
  city: "NYC 311 and HPD records",
  repairSpeed: "LemonAid repair records",
  rent: "Asking rent (String)",
  quotes: "Tenant quotes (String)",
  nearby: "HPD open violations nearby",
  photoReuse: "TinEye photo search (String)",
  deedOwner: "ACRIS deed records",
};

export type SourceKey = keyof typeof SITE;

class Timeout extends Error {}

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Timeout(`timed out after ${ms} ms`)), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

const COMPANY_WORDS = /\b(llc|l l c|inc|incorporated|corp|corporation|co|company|ltd|lp|l p|the)\b/g;
const normName = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(COMPANY_WORDS, " ")
    .replace(/\s+/g, " ")
    .trim();

/** True when two owner or lister names are the same party, ignoring case, punctuation and LLC/Inc. */
export function namesMatch(a: string, b: string): boolean {
  const x = normName(a);
  const y = normName(b);
  if (!x || !y) return false;
  return x === y || x.includes(y) || y.includes(x);
}

export const looksLikeUrl = (q: string) => /^https?:\/\/\S+$/i.test(q.trim());

/**
 * Builds the report for an NYC street address or a pasted listing URL.
 * Returns null when no NYC building matches. Throws only when the address
 * itself can't be looked up (the route turns that into a 503).
 */
export async function buildAddressReport(q: string, sources: AddressSources, budgetMs = REPORT_BUDGET_MS): Promise<AddressReport | null> {
  const started = Date.now();
  const runLog: AddressReport["runLog"] = [];
  const remaining = () => Math.max(250, budgetMs - (Date.now() - started));

  const site = (key: SourceKey) => (sources.isDemo?.(key) ? `${SITE[key]} - demo data` : SITE[key]);

  async function run<T>(key: SourceKey, work: () => Promise<T>, fallback: T, rethrow = false): Promise<T> {
    const t0 = Date.now();
    try {
      const value = await withTimeout(work(), Math.min(SOURCE_TIMEOUT_MS[key], remaining()));
      runLog.push({ site: site(key), ms: Date.now() - t0, ok: true });
      return value;
    } catch (error) {
      runLog.push({ site: site(key), ms: Date.now() - t0, ok: false });
      if (rethrow) throw error;
      if (!(error instanceof Timeout)) console.warn(`Address report: ${SITE[key]} failed`, error);
      return fallback;
    }
  }

  // 1. A pasted listing gives us the address, the photos and who listed it.
  let listing: Listing | null = null;
  let address = q.trim();
  if (looksLikeUrl(address)) {
    listing = await run("listing", () => sources.listing(address), null);
    if (!listing?.address) return null;
    address = listing.address;
  }

  // 2. The building itself. Without it there is no report.
  const where = await run("locate", () => sources.locate(address), null, true);
  if (!where) return null;
  const { building } = where;

  // 3. Everything else, in parallel.
  const emptyCity = buildHistory(building, { complaints: [], violations: [] }, []);
  const [city, repairSpeed, rent, quotes, nearbyViolations, reusedPhotoUrls, deedOwner] = await Promise.all([
    run("city", () => sources.city(building), emptyCity),
    run("repairSpeed", () => sources.repairSpeed(building.bbl), seededRepairSpeed(building.bbl)),
    run("rent", () => sources.rent(where), null),
    run("quotes", () => sources.quotes(building), []),
    run("nearby", () => sources.nearby(where), []),
    listing?.photoUrls.length ? run("photoReuse", () => sources.photoReuse(listing.photoUrls), []) : Promise.resolve([]),
    listing?.listerName ? run("deedOwner", () => sources.deedOwner(building), null) : Promise.resolve(null),
  ]);

  return {
    building,
    repairSpeed,
    scamFlags: {
      reusedPhotoUrls,
      listerMatchesDeedOwner: listing?.listerName && deedOwner ? namesMatch(listing.listerName, deedOwner) : null,
    },
    city,
    rent,
    quotes,
    nearbyViolations,
    runLog,
  };
}
