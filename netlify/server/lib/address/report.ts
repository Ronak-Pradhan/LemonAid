import type { CityRepairStats } from "./cityRepairStats.ts";
import type { BuildingInfo, BuildingResponse } from "../../../../shared/contract.ts";
import { isMock } from "../mock.ts";
import { lookupBuilding } from "../nyc/address.ts";
import { buildingHistory } from "../nyc/hpd.ts";
import { buildingZip, matchesDeedOwner, nearbyViolations } from "./city.ts";
import { askingRent, listingUrl, readListing, reusedPhoto, tenantQuotes, searchDiscussions, searchRentalPrices, buildingRentals, setStringBudget, stringBudgetLeft, buildingReputation, type BuildingReputation, type IndexedDiscussion } from "./string.ts";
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
  runLog: { site: string; ms: number; ok: boolean; empty?: boolean; reason?: string }[];
};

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
  async function read<T>(site: string, source: () => Promise<T>): Promise<T> {
    const start = Date.now();
    try {
      signal.throwIfAborted();
      const value = await Promise.race([source(), deadline]);
      runLog.push({
        site,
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
      runLog.push({ site, ms: Date.now() - start, ok: false, ...(reason ? { reason } : {}) });
      throw error;
    }
  }
  try {
    // Without a String key, the String-backed cards replay demo data and the run log says so.
    const mock = isMock("string");
    let input = { address: q, lister: "", photos: [] as string[] };
    let demoReused: string[] | null = null;
    if (listing) {
      if (mock) {
        const demo = await read("Listing (String)" + DEMO_SUFFIX, () => replayDemo({ ms: 1100, value: demoListing(listing.origin + listing.pathname.replace(/\/$/, "")) }, signal));
        if (!demo) throw new AddressError(422, "Enter the street address to check this listing in demo mode.");
        input = { address: demo.address, lister: demo.lister, photos: demo.photos };
        demoReused = demo.reused;
      } else {
        input = await read("Listing", () => readListing(listing, signal));
      }
    }
    const building = await read("NYC address", () => lookupBuilding(input.address));
    if (!building) throw new AddressError(404, "No NYC building matched that address.");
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
    const photos = demoReused
      ? read("TinEye (String)" + DEMO_SUFFIX, () => replayDemo({ ms: 1750, value: demoReused }, signal)).catch(() => [])
      : Promise.all(input.photos.map(async photo => {
        const reused = await read("TinEye", () => reusedPhoto(photo, listing!, signal)).catch(() => false);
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
