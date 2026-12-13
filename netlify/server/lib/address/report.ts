import type { CityRepairStats } from "./cityRepairStats.ts";
import type { BuildingInfo, BuildingResponse } from "../../../../shared/contract.ts";
import { isMock } from "../mock.ts";
import { lookupBuilding } from "../nyc/address.ts";
import { buildingHistory } from "../nyc/hpd.ts";
import { buildingZip, matchesDeedOwner, nearbyViolations } from "./city.ts";
import { addressFromListingUrl, askingRent, listingUrl, readListing, tenantQuotes, searchDiscussions, searchRentalPrices, buildingRentals, setStringBudget, stringBudgetLeft, buildingReputation, type BuildingReputation, type IndexedDiscussion } from "./string.ts";
import { DEMO_SUFFIX, demoListing, demoQuotes, demoQuotesSavedAt, demoRent, hasDemoQuotes, hasDemoRent, replayDemo } from "./demo.ts";
import { repairSpeedFor } from "./repairSpeed.ts";

type RepairSpeed = Awaited<ReturnType<typeof repairSpeedFor>>;
export type AddressReport = {
  cityRepairStats?: CityRepairStats | null;
  building: BuildingInfo; city: BuildingResponse; repairSpeed: RepairSpeed;
  scamFlags: { listerMatchesDeedOwner: boolean | null };
  rent: Awaited<ReturnType<typeof askingRent>>;
  buildingRent: Awaited<ReturnType<typeof buildingRentals>>;
  quotes: Awaited<ReturnType<typeof tenantQuotes>>;
  discussions: IndexedDiscussion[];
  reputation?: BuildingReputation | null;
  additionalRentals: Awaited<ReturnType<typeof searchRentalPrices>>;
  nearbyViolations: Awaited<ReturnType<typeof nearbyViolations>>;
  runLog: RunStep[];
};

/*
  One run-log row. site is the English label (kept so old records still render);
  code + param let the client show the step in the reader's language; demo marks a
  saved copy replayed instead of a live fetch (no String key, or the live source
  failed), and savedAt is the day that copy was recorded, when known.
*/
export type RunStep = { site: string; code?: string; param?: string; demo?: true; savedAt?: string; ms: number; ok: boolean; empty?: boolean; reason?: string };

/** Run-log label for a known demo listing URL (replayed in every mode). */
const DEMO_LISTING_STEP = "Listing (demo listing)";

export class AddressError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function buildAddressReport(query: string): Promise<AddressReport> {
  const q = query.trim();
  const listing = listingUrl(q);
  if ((!listing && (!/^\d+\S*\s+\S/.test(q) || q.length > 200)) || q.length > 2048) {
    throw new AddressError(400, "Enter a NYC street address or a supported rental listing URL.");
  }
  // One budget includes listing resolution and T9, whose helpers have their own timeouts.
  const controller = new AbortController();
  const { signal } = controller;
  setStringBudget(signal, listing ? 8 : 5);
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new AddressError(504, "The address lookup timed out."));
    }, 30_000);
  });
  const runLog: AddressReport["runLog"] = [];
  async function read<T>(site: string, source: () => Promise<T>, code?: string, savedAt?: string): Promise<T> {
    const start = Date.now();
    const step = { site, ...(code ? { code } : {}), ...(site.endsWith(DEMO_SUFFIX) || site === DEMO_LISTING_STEP ? { demo: true as const } : {}), ...(savedAt ? { savedAt } : {}) };
    try {
      signal.throwIfAborted();
      const value = await Promise.race([source(), deadline]);
      runLog.push({
        ...step,
        ms: Date.now() - start,
        ok: true,
        ...(value === null || (Array.isArray(value) && value.length === 0)
          ? { empty: true } : {}),
      });
      return value;
    } catch (error) {
      const message = error instanceof Error ? error.message : "";
      const reason = message.includes("402") || message.includes("credits unavailable") ? "String credits unavailable"
        : message.includes("budget") ? "Request budget reached" : undefined;
      runLog.push({ ...step, ms: Date.now() - start, ok: false, ...(reason ? { reason } : {}) });
      throw error;
    }
  }
  try {
    // Without a String key, the String-backed cards replay demo data and the run log says so.
    const mock = isMock("string");
    let input = { address: q, lister: "" };
    if (listing) {
      // A known demo URL (fixtures/address/listings.json) replays in every mode: its lister is
      // made up, but the building and its ACRIS deed check below are real.
      const demo = demoListing(listing.origin + listing.pathname.replace(/\/$/, ""));
      if (demo) {
        await read(DEMO_LISTING_STEP, () => replayDemo({ ms: 1100, value: demo }, signal), "listing");
        input = { address: demo.address, lister: demo.lister };
      } else if (mock) {
        throw new AddressError(422, "Enter the street address to check this listing in demo mode.");
      } else {
        // A listing String cannot read still gets a report when its URL names the address.
        input = await read("Listing", () => readListing(listing, signal), "listing").catch(error => {
          if (error instanceof AddressError) throw error; // the overall timeout
          const address = addressFromListingUrl(listing);
          if (!address) throw new AddressError(422, "We could not read that listing. Enter the street address instead.");
          return { address, lister: "" };
        });
      }
    }
    const building = await read("NYC address", () => lookupBuilding(input.address), "address");
    if (!building) throw new AddressError(404, "No NYC building matched that address.");
    const history = read("Building history", () => buildingHistory(building.bbl), "history").catch(() => ({ categories: [], timeline: [], cityRepairStats: null }));
    const nearby = read("HPD nearby violations", () => nearbyViolations(building, signal), "nearby").catch(() => []);
    const speed = read("LemonAid repair records", () => repairSpeedFor(building.bbl), "repairs").catch(() => ({ medianDays: 0, confirmedRepairs: 0, demo: false }));
    const zip = buildingZip(building, signal).catch(() => null);
    const demoRentCard = (exact: boolean) =>
      read("Asking rents (String)" + DEMO_SUFFIX, async () => demoRent(await zip, { exact, signal }), "rent").catch(() => null);
    const demoQuotesCard = () => read("Tenant quotes (String)" + DEMO_SUFFIX, () => demoQuotes(building.bbl, signal), "quotes", demoQuotesSavedAt()).catch(() => []);

    // Prioritize exact-building inventory. The shared budget also covers any
    // optional listing/scam calls; no expensive multi-provider fan-out.
    const buildingRentPromise = mock ? Promise.resolve(null) : read("Exact building availability", async () =>
      buildingRentals(building, await zip, signal), "buildingRent").catch(() => null);
    const rent = mock ? demoRentCard(false) : read("Realtor.com asking rents", async () => {
      const z = await zip;
      return z ? askingRent(z, signal) : null;
    }, "rent").catch(() => null).then(async live => live ?? (hasDemoRent(await zip) ? demoRentCard(true) : null));
    const discussions = mock ? Promise.resolve([]) : read("Openigloo / Reddit / Facebook search", () =>
      searchDiscussions(building, "all", signal), "reviewSearch").catch(() => []);
    const additionalRentals: Awaited<ReturnType<typeof searchRentalPrices>> = [];
    // Direct review extraction is optional and only starts with two requests left.
    const reputation = mock ? Promise.resolve(null) :
      discussions.then(found => {
        if (!found.some(d => d.site === "openigloo.com")) return null;
        return read("Building reputation", () =>
          buildingReputation(building, found, signal), "quotes"
        ).catch(() => null);
      });

    const quotes = mock
      ? (hasDemoQuotes(building.bbl) ? demoQuotesCard() : Promise.resolve([]))
      : Promise.all([reputation, rent, buildingRentPromise]).then(async ([profile]) => {
          if (profile?.quotes.length) return profile.quotes;
          if (!profile && stringBudgetLeft(signal) >= 2) {
            const live = await read("openigloo reviews", () =>
              tenantQuotes(building, signal), "quotes"
            ).catch(() => []);
            if (live.length) return live;
          }
          return hasDemoQuotes(building.bbl) ? demoQuotesCard() : [];
        });
    const matches = input.lister ? read("ACRIS deed", () => matchesDeedOwner(building.bbl, input.lister, signal), "deed").catch(() => null) : null;
    const [city, nearbyPoints, prices, excerpts, ownerMatch, repairSpeed, indexedDiscussions, extraRentals] =
      await Promise.all([history, nearby, rent, quotes, matches, speed, discussions, additionalRentals]);
    const buildingRent = await buildingRentPromise;
    return {
      building,
      cityRepairStats: city.cityRepairStats ?? null,
      city: { building, categories: city.categories, timeline: city.timeline }, nearbyViolations: nearbyPoints, rent: prices, quotes: excerpts, repairSpeed,
      buildingRent, reputation: await reputation, discussions: indexedDiscussions, additionalRentals: extraRentals,
      scamFlags: { listerMatchesDeedOwner: ownerMatch }, runLog };
  } finally {
    clearTimeout(timer!);
  }
}


const inFlightReports = new Map<string, Promise<AddressReport>>();

export function addressReport(query: string): Promise<AddressReport> {
  const trimmed = query.trim();
  const key = listingUrl(trimmed)
    ? trimmed
    : trimmed.toLowerCase().replace(/\\s+/g, " ");

  const existing = inFlightReports.get(key);
  if (existing) {
    console.log("[Address] Reusing in-flight report", key);
    return existing;
  }

  const pending = buildAddressReport(query).finally(() => {
    if (inFlightReports.get(key) === pending) inFlightReports.delete(key);
  });

  inFlightReports.set(key, pending);
  return pending;
}
