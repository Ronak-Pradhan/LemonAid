import type { BuildingInfo, BuildingResponse } from "../../../../shared/contract.ts";
import { fixture, isMock } from "../mock.ts";
import { lookupBuilding } from "../nyc/address.ts";
import { buildingHistory } from "../nyc/hpd.ts";
import { buildingZip, matchesDeedOwner, nearbyViolations } from "./city.ts";
import { askingRent, listingUrl, readListing, reusedPhoto, tenantQuotes, searchDiscussions, searchRentalPrices, type IndexedDiscussion } from "./string.ts";

type RepairSpeed = { medianDays: number; confirmedRepairs: number; demo: boolean };
export type AddressReport = {
  building: BuildingInfo; city: BuildingResponse; repairSpeed: RepairSpeed;
  scamFlags: { reusedPhotoUrls: string[]; listerMatchesDeedOwner: boolean | null };
  rent: Awaited<ReturnType<typeof askingRent>>;
  quotes: Awaited<ReturnType<typeof tenantQuotes>>;
  discussions: IndexedDiscussion[];
  additionalRentals: Awaited<ReturnType<typeof searchRentalPrices>>;
  nearbyViolations: Awaited<ReturnType<typeof nearbyViolations>>;
  runLog: { site: string; ms: number; ok: boolean }[];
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
      runLog.push({ site, ms: Date.now() - start, ok: true });
      return value;
    } catch (error) {
      runLog.push({ site, ms: Date.now() - start, ok: false });
      throw error;
    }
  }
  try {
    const mock = isMock("string");
    let input = { address: q, lister: "", photos: [] as string[] };
    if (listing) {
      if (mock) {
        const listings = fixture<Record<string, string>>("address/listings.json");
        const address = listings[listing.origin + listing.pathname.replace(/\/$/, "")];
        if (!address) throw new AddressError(422, "Enter the street address to check this listing in demo mode.");
        input.address = address;
      } else {
        input = await read("Listing", () => readListing(listing, signal));
      }
    }
    const building = await read("NYC address", () => lookupBuilding(input.address));
    if (!building) throw new AddressError(404, "No NYC building matched that address.");
    const history = read("Building history", () => buildingHistory(building.bbl)).catch(() => ({ categories: [], timeline: [] }));
    const nearby = read("HPD nearby violations", () => nearbyViolations(building, signal)).catch(() => []);
    const zipPromise = mock
      ? Promise.resolve(null)
      : buildingZip(building, signal).catch(() => null);

    const discussions = mock ? Promise.resolve([]) : Promise.all(
      ["openigloo.com", "reddit.com", "facebook.com"].map(domain =>
        read(domain + " indexed search", () =>
          searchDiscussions(building, domain, signal)
        ).catch(() => [])
      )
    ).then(results => results.flat());

    const additionalRentals = mock ? Promise.resolve([]) : Promise.all(
      ["streeteasy.com", "zillow.com", "apartments.com", "redfin.com"].map(domain =>
        read(domain + " rental search", async () => {
          const zip = await zipPromise;
          return zip ? searchRentalPrices(zip, domain, signal) : [];
        }).catch(() => [])
      )
    ).then(results => {
      const unique = new Map(
        results.flat().map(item => [item.address, item])
      );
      return [...unique.values()];
    });

    const rent = mock ? null : read("Realtor.com asking rents", async () => {
      const zip = await zipPromise;
      return zip ? askingRent(zip, signal) : null;
    }).catch(() => null);
    const quotes = mock ? [] : read("openigloo reviews", () => tenantQuotes(building, signal)).catch(() => []);
    const matches = input.lister ? read("ACRIS deed", () => matchesDeedOwner(building.bbl, input.lister, signal)).catch(() => null) : null;
    const photos = Promise.all(input.photos.map(async photo => {
      const reused = await read("TinEye", () => reusedPhoto(photo, listing!, signal)).catch(() => false);
      return reused ? [photo] : [];
    }));
    const [city, nearbyPoints, prices, excerpts, ownerMatch, photoResults, indexedDiscussions, extraRentals] = await Promise.all([history, nearby, rent, quotes, matches, photos, discussions, additionalRentals]);
    const speeds = fixture<Record<string, RepairSpeed>>("address/repair-speed.json");
    return { building, city: { building, ...city }, nearbyViolations: nearbyPoints, rent: prices, quotes: excerpts, discussions: indexedDiscussions, additionalRentals: extraRentals,
      repairSpeed: speeds[building.bbl] ?? { medianDays: 0, confirmedRepairs: 0, demo: true },
      scamFlags: { reusedPhotoUrls: photoResults.flat(), listerMatchesDeedOwner: ownerMatch }, runLog };
  } finally {
    clearTimeout(timer!);
  }
}
