import type { BuildingInfo, BuildingResponse } from "../../../../shared/contract.ts";
import { isMock } from "../mock.ts";
import { lookupBuilding } from "../nyc/address.ts";
import { buildingHistory } from "../nyc/hpd.ts";
import { buildingZip, matchesDeedOwner, nearbyViolations } from "./city.ts";
import { askingRent, listingUrl, readListing, reusedPhoto, tenantQuotes, searchDiscussions, searchRentalPrices, type IndexedDiscussion } from "./string.ts";
import { DEMO_SUFFIX, demoListing, demoQuotes, demoRent, hasDemoQuotes, hasDemoRent, replayDemo } from "./demo.ts";
import { repairSpeedFor, seededRepairSpeed } from "./repairSpeed.ts";

type RepairSpeed = Awaited<ReturnType<typeof repairSpeedFor>>;
export type AddressReport = {
  building: BuildingInfo; city: BuildingResponse; repairSpeed: RepairSpeed;
  scamFlags: { reusedPhotoUrls: string[]; listerMatchesDeedOwner: boolean | null };
  rent: Awaited<ReturnType<typeof askingRent>>;
  quotes: Awaited<ReturnType<typeof tenantQuotes>>;
  discussions: IndexedDiscussion[];
  additionalRentals: Awaited<ReturnType<typeof searchRentalPrices>>;
  nearbyViolations: Awaited<ReturnType<typeof nearbyViolations>>;
  runLog: { site: string; ms: number; ok: boolean; empty?: boolean }[];
};

export class AddressError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function addressReport(query: string): Promise<AddressReport> {
  const q = query.trim();
  const listing = listingUrl(q);
  if ((!listing && (!/^\d+\S*\s+\S/.test(q) || q.length > 200)) || q.length > 2048) {
    throw new AddressError(400, "Enter a NYC street address or a supported rental listing URL.");
  }
  // One budget includes listing resolution and T9, whose helpers have their own timeouts.
  const controller = new AbortController();
  const { signal } = controller;
  let timer: ReturnType<typeof setTimeout>;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new AddressError(504, "The address lookup timed out."));
    }, 11_000);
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
      runLog.push({ site, ms: Date.now() - start, ok: false });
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
    const history = read("Building history", () => buildingHistory(building.bbl)).catch(() => ({ categories: [], timeline: [] }));
    const nearby = read("HPD nearby violations", () => nearbyViolations(building, signal)).catch(() => []);
    const speed = read("LemonAid repair records", () => repairSpeedFor(building.bbl)).catch(() => seededRepairSpeed(building.bbl));
    const zip = buildingZip(building, signal).catch(() => null);
    const discussions = mock ? Promise.resolve([]) : Promise.all(
      ["openigloo.com", "reddit.com", "facebook.com"].map(domain =>
        read(domain + " indexed search", () => searchDiscussions(building, domain, signal)).catch(() => []),
      ),
    ).then(results => results.flat());
    const additionalRentals = mock ? Promise.resolve([]) : Promise.all(
      ["streeteasy.com", "zillow.com", "apartments.com", "redfin.com"].map(domain =>
        read(domain + " rental search", async () => {
          const z = await zip;
          return z ? searchRentalPrices(z, domain, signal) : [];
        }).catch(() => []),
      ),
    ).then(results => [...new Map(results.flat().map(item => [item.address.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(), item])).values()]);
    const demoRentCard = (exact: boolean) =>
      read("Asking rents (String)" + DEMO_SUFFIX, async () => demoRent(await zip, { exact, signal })).catch(() => null);
    const demoQuotesCard = () => read("Tenant quotes (String)" + DEMO_SUFFIX, () => demoQuotes(building.bbl, signal)).catch(() => []);
    // Live String first; if it fails or finds nothing, a recorded entry for this exact ZIP or building (never a guess).
    const rent = mock ? demoRentCard(false) : read("Realtor.com asking rents", async () => {
      const z = await zip;
      return z ? askingRent(z, signal) : null;
    }).catch(() => null).then(async live => live ?? (hasDemoRent(await zip) ? demoRentCard(true) : null));
    const quotes = mock ? (hasDemoQuotes(building.bbl) ? demoQuotesCard() : Promise.resolve([])) : read("openigloo reviews", () => tenantQuotes(building, signal))
      .catch(() => []).then(live => live.length || !hasDemoQuotes(building.bbl) ? live : demoQuotesCard());
    const matches = input.lister ? read("ACRIS deed", () => matchesDeedOwner(building.bbl, input.lister, signal)).catch(() => null) : null;
    const photos = demoReused
      ? read("TinEye (String)" + DEMO_SUFFIX, () => replayDemo({ ms: 1750, value: demoReused }, signal)).catch(() => [])
      : Promise.all(input.photos.map(async photo => {
        const reused = await read("TinEye", () => reusedPhoto(photo, listing!, signal)).catch(() => false);
        return reused ? [photo] : [];
      })).then(found => found.flat());
    const [city, nearbyPoints, prices, excerpts, ownerMatch, photoResults, repairSpeed, indexedDiscussions, extraRentals] =
      await Promise.all([history, nearby, rent, quotes, matches, photos, speed, discussions, additionalRentals]);
    return { building, city: { building, ...city }, nearbyViolations: nearbyPoints, rent: prices, quotes: excerpts, repairSpeed,
      discussions: indexedDiscussions, additionalRentals: extraRentals,
      scamFlags: { reusedPhotoUrls: photoResults, listerMatchesDeedOwner: ownerMatch }, runLog };
  } finally {
    clearTimeout(timer!);
  }
}
