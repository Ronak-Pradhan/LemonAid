import type { CityRepairStats } from "./cityRepairStats.ts";
import type { BuildingInfo, BuildingResponse } from "../../../../shared/contract.ts";
import { isMock } from "../mock.ts";
import { lookupBuilding } from "../nyc/address.ts";
import { buildingHistory } from "../nyc/hpd.ts";
import { buildingZip, matchesDeedOwner, nearbyViolations } from "./city.ts";
<<<<<<< HEAD
import { askingRent, listingUrl, readListing, reusedPhoto, tenantQuotes, searchDiscussions, searchRentalPrices, buildingRentals, setStringBudget, stringBudgetLeft, buildingReputation, type BuildingReputation, type IndexedDiscussion } from "./string.ts";
=======
import { addressFromListingUrl, askingRent, listingUrl, readListing, reusedPhoto, tenantQuotes, searchDiscussions, searchRentalPrices, type IndexedDiscussion } from "./string.ts";
>>>>>>> origin/main
import { DEMO_SUFFIX, demoListing, demoQuotes, demoRent, hasDemoQuotes, hasDemoRent, replayDemo } from "./demo.ts";
import { repairSpeedFor } from "./repairSpeed.ts";

type RepairSpeed = Awaited<ReturnType<typeof repairSpeedFor>>;
export type AddressReport = {
  cityRepairStats?: CityRepairStats | null;
  building: BuildingInfo; city: BuildingResponse; repairSpeed: RepairSpeed;
  scamFlags: { reusedPhotoUrls: string[]; listerMatchesDeedOwner: boolean | null };
  rent: Awaited<ReturnType<typeof askingRent>>;
  buildingRent: Awaited<ReturnType<typeof buildingRentals>>;
  quotes: Awaited<ReturnType<typeof tenantQuotes>>;
  discussions: IndexedDiscussion[];
  reputation?: BuildingReputation | null;
  additionalRentals: Awaited<ReturnType<typeof searchRentalPrices>>;
  nearbyViolations: Awaited<ReturnType<typeof nearbyViolations>>;
<<<<<<< HEAD
  runLog: { site: string; ms: number; ok: boolean; empty?: boolean; reason?: string }[];
=======
  runLog: RunStep[];
>>>>>>> origin/main
};

/*
  One run-log row. site is the English label (kept so old records still render);
  code + param let the client show the step in the reader's language; demo marks a
  recorded replay (no String key, or the live source failed).
*/
export type RunStep = { site: string; code?: string; param?: string; demo?: true; ms: number; ok: boolean; empty?: boolean };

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
  async function read<T>(site: string, source: () => Promise<T>, code?: string, param?: string): Promise<T> {
    const start = Date.now();
    const step = { site, ...(code ? { code } : {}), ...(param ? { param } : {}), ...(site.endsWith(DEMO_SUFFIX) || site === DEMO_LISTING_STEP ? { demo: true as const } : {}) };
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
<<<<<<< HEAD
      const message = error instanceof Error ? error.message : "";
      const reason = message.includes("402") || message.includes("credits unavailable") ? "String credits unavailable"
        : message.includes("budget") ? "Request budget reached" : undefined;
      runLog.push({ site, ms: Date.now() - start, ok: false, ...(reason ? { reason } : {}) });
=======
      runLog.push({ ...step, ms: Date.now() - start, ok: false });
>>>>>>> origin/main
      throw error;
    }
  }
  try {
    // Without a String key, the String-backed cards replay demo data and the run log says so.
    const mock = isMock("string");
    let input = { address: q, lister: "", photos: [] as string[] };
    let demoReused: string[] | null = null;
    if (listing) {
      // A known demo URL (fixtures/address/listings.json) replays in every mode: its lister and photos are
      // made up, but the building and its ACRIS deed check below are real.
      const demo = demoListing(listing.origin + listing.pathname.replace(/\/$/, ""));
      if (demo) {
        await read(DEMO_LISTING_STEP, () => replayDemo({ ms: 1100, value: demo }, signal), "listing");
        input = { address: demo.address, lister: demo.lister, photos: demo.photos };
        demoReused = demo.photos.length ? demo.reused : null;
      } else if (mock) {
        throw new AddressError(422, "Enter the street address to check this listing in demo mode.");
      } else {
        // A listing String cannot read still gets a report when its URL names the address.
        input = await read("Listing", () => readListing(listing, signal), "listing").catch(error => {
          if (error instanceof AddressError) throw error; // the overall timeout
          const address = addressFromListingUrl(listing);
          if (!address) throw new AddressError(422, "We could not read that listing. Enter the street address instead.");
          return { address, lister: "", photos: [] as string[] };
        });
      }
    }
    const building = await read("NYC address", () => lookupBuilding(input.address), "address");
    if (!building) throw new AddressError(404, "No NYC building matched that address.");
<<<<<<< HEAD
    const history = read("Building history", () => buildingHistory(building.bbl)).catch(() => ({ categories: [], timeline: [], cityRepairStats: null }));
    const nearby = read("HPD nearby violations", () => nearbyViolations(building, signal)).catch(() => []);
    const speed = read("LemonAid repair records", () => repairSpeedFor(building.bbl)).catch(() => ({ medianDays: 0, confirmedRepairs: 0, demo: false }));
    const zip = buildingZip(building, signal).catch(() => null);
    const demoRentCard = (exact: boolean) =>
      read("Asking rents (String)" + DEMO_SUFFIX, async () => demoRent(await zip, { exact, signal })).catch(() => null);
    const demoQuotesCard = () => read("Tenant quotes (String)" + DEMO_SUFFIX, () => demoQuotes(building.bbl, signal)).catch(() => []);

    // Prioritize exact-building inventory. The shared budget also covers any
    // optional listing/scam calls; no expensive multi-provider fan-out.
    const buildingRentPromise = mock ? Promise.resolve(null) : read("Exact building availability", async () =>
      buildingRentals(building, await zip, signal)).catch(() => null);
    const rent = mock ? demoRentCard(false) : read("Realtor.com asking rents", async () => {
      const z = await zip;
      return z ? askingRent(z, signal) : null;
    }).catch(() => null).then(async live => live ?? (hasDemoRent(await zip) ? demoRentCard(true) : null));
    const discussions = mock ? Promise.resolve([]) : read("Openigloo / Reddit / Facebook search", () =>
      searchDiscussions(building, "all", signal)).catch(() => []);
    const additionalRentals: Awaited<ReturnType<typeof searchRentalPrices>> = [];
    // Direct review extraction is optional and only starts with two requests left.
    const reputation = mock ? Promise.resolve(null) :
      discussions.then(found => {
        if (!found.some(d => d.site === "openigloo.com")) return null;
        return read("Building reputation", () =>
          buildingReputation(building, found, signal)
        ).catch(() => null);
      });

    const quotes = mock
      ? (hasDemoQuotes(building.bbl) ? demoQuotesCard() : Promise.resolve([]))
      : Promise.all([reputation, rent, buildingRentPromise]).then(async ([profile]) => {
          if (profile?.quotes.length) return profile.quotes;
          if (!profile && stringBudgetLeft(signal) >= 2) {
            const live = await read("openigloo reviews", () =>
              tenantQuotes(building, signal)
            ).catch(() => []);
            if (live.length) return live;
          }
          return hasDemoQuotes(building.bbl) ? demoQuotesCard() : [];
        });
    const matches = input.lister ? read("ACRIS deed", () => matchesDeedOwner(building.bbl, input.lister, signal)).catch(() => null) : null;
=======
    const history = read("Building history", () => buildingHistory(building.bbl), "history").catch(() => ({ categories: [], timeline: [] }));
    const nearby = read("HPD nearby violations", () => nearbyViolations(building, signal), "nearby").catch(() => []);
    const speed = read("LemonAid repair records", () => repairSpeedFor(building.bbl), "repairs").catch(() => seededRepairSpeed(building.bbl));
    const zip = buildingZip(building, signal).catch(() => null);
    const discussions = mock ? Promise.resolve([]) : Promise.all(
      ["openigloo.com", "reddit.com", "facebook.com"].map(domain =>
        read(domain + " indexed search", () => searchDiscussions(building, domain, signal), "discussions", domain).catch(() => []),
      ),
    ).then(results => results.flat());
    const additionalRentals = mock ? Promise.resolve([]) : Promise.all(
      ["streeteasy.com", "zillow.com", "apartments.com", "redfin.com"].map(domain =>
        read(domain + " rental search", async () => {
          const z = await zip;
          return z ? searchRentalPrices(z, domain, signal) : [];
        }, "rentals", domain).catch(() => []),
      ),
    ).then(results => [...new Map(results.flat().map(item => [item.address.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), item])).values()]);
    const demoRentCard = (exact: boolean) =>
      read("Asking rents (String)" + DEMO_SUFFIX, async () => demoRent(await zip, { exact, signal }), "rent").catch(() => null);
    const demoQuotesCard = () => read("Tenant quotes (String)" + DEMO_SUFFIX, () => demoQuotes(building.bbl, signal), "quotes").catch(() => []);
    // Live String first; if it fails or finds nothing, a recorded entry for this exact ZIP or building (never a guess).
    const rent = mock ? demoRentCard(false) : read("Realtor.com asking rents", async () => {
      const z = await zip;
      return z ? askingRent(z, signal) : null;
    }, "rent").catch(() => null).then(async live => live ?? (hasDemoRent(await zip) ? demoRentCard(true) : null));
    const quotes = mock ? (hasDemoQuotes(building.bbl) ? demoQuotesCard() : Promise.resolve([])) : read("openigloo reviews", () => tenantQuotes(building, signal), "quotes")
      .catch(() => []).then(live => live.length || !hasDemoQuotes(building.bbl) ? live : demoQuotesCard());
    const matches = input.lister ? read("ACRIS deed", () => matchesDeedOwner(building.bbl, input.lister, signal), "deed").catch(() => null) : null;
>>>>>>> origin/main
    const photos = demoReused
      ? read("TinEye (String)" + DEMO_SUFFIX, () => replayDemo({ ms: 1750, value: demoReused }, signal), "photos").catch(() => [])
      : Promise.all(input.photos.map(async photo => {
        const reused = await read("TinEye", () => reusedPhoto(photo, listing!, signal), "photos").catch(() => false);
        return reused ? [photo] : [];
      })).then(found => found.flat());
    const [city, nearbyPoints, prices, excerpts, ownerMatch, photoResults, repairSpeed, indexedDiscussions, extraRentals] =
      await Promise.all([history, nearby, rent, quotes, matches, photos, speed, discussions, additionalRentals]);
    const buildingRent = await buildingRentPromise;
    return {
      building,
      cityRepairStats: city.cityRepairStats ?? null,
      city: { building, categories: city.categories, timeline: city.timeline }, nearbyViolations: nearbyPoints, rent: prices, quotes: excerpts, repairSpeed,
      buildingRent, reputation: await reputation, discussions: indexedDiscussions, additionalRentals: extraRentals,
      scamFlags: { reusedPhotoUrls: photoResults, listerMatchesDeedOwner: ownerMatch }, runLog };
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
