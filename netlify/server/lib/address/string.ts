import type { BuildingInfo } from "../../../../shared/contract.ts";
import { canonicalStreet, validateBuildingRent } from "./buildingRent.ts";
import { validMonthlyRent, validStreetAddress, individualRental, safePath, relevantDiscussion } from "./quality.ts";

const rentalSites = ["streeteasy.com", "realtor.com", "zillow.com", "apartments.com", "redfin.com"];

function httpsUrl(raw: unknown): URL | null {
  if (typeof raw !== "string" || !URL.canParse(raw)) return null;
  const url = new URL(raw);
  return url.protocol === "https:" && !url.username && !url.password && !url.port ? url : null;
}

function onSite(url: URL, domain: string) {
  return url.hostname === domain || url.hostname.endsWith("." + domain);
}

export function listingUrl(raw: string) {
  const url = httpsUrl(raw);
  return url && rentalSites.some(domain => onSite(url, domain)) ? url : null;
}

<<<<<<< HEAD
const requestBudgets = new WeakMap<AbortSignal, number>();
const responseCache = new Map<string, { body: string; expires: number; checkedAt: string }>();
let currentKey: string | undefined;
let blockedUntil = 0;
export function setStringBudget(signal: AbortSignal, count: number) {
  requestBudgets.set(signal, count);
}
export function stringBudgetLeft(signal: AbortSignal) {
  return requestBudgets.get(signal) ?? Infinity;
=======
/** The street address a listing URL spells out ("/building/2800-creston-avenue-bronx"), or null. */
export function addressFromListingUrl(url: URL): string | null {
  const slug = url.pathname.split("/").find(part => /^\d+[a-z]?-[a-z]+-[a-z]/i.test(part));
  if (!slug) return null;
  const address = slug.replace(/[-_]+/g, " ").trim();
  return address.length <= 200 && /^\d+[a-z]?\s+[a-z0-9 ]+$/i.test(address) ? address : null;
>>>>>>> origin/main
}

async function request(endpoint: "search" | "fetch", payload: object, signal: AbortSignal) {
  signal.throwIfAborted();
  const test = process.env.NODE_ENV === "test";
  if (currentKey !== process.env.STRING_API_KEY) {
    currentKey = process.env.STRING_API_KEY;
    responseCache.clear();
    blockedUntil = 0;
  }
  const key = endpoint + ":" + JSON.stringify(payload);
  const cached = responseCache.get(key);
  if (!test && cached && cached.expires > Date.now()) {
    console.log("[String] Cache hit", endpoint, payload);
    return new Response(cached.body, { headers: { "Content-Type": "application/json", "x-lemonaid-checked-at": cached.checkedAt } });
  }
  if (!test && blockedUntil > Date.now()) throw new Error("String credits unavailable (402 cooldown)");
  const remaining = requestBudgets.get(signal);
  if (remaining !== undefined) {
    if (remaining <= 0) throw new Error("String request budget reached");
    requestBudgets.set(signal, remaining - 1);
  }
  const started = Date.now();
  if (!test) console.log("[String] Request", endpoint, payload);
  const response = await fetch("https://request.usestring.ai/v1/" + endpoint, {
    method: "POST", signal, headers: {
      Authorization: "Bearer " + process.env.STRING_API_KEY, "Content-Type": "application/json",
    }, body: JSON.stringify(payload),
  });
  const status = Number(response.headers.get("x-status-code") ?? 200);
  if (!test) console.log("[String] Response", {
    endpoint, status: response.status,
    upstreamStatus: status, ms: Date.now() - started
  });
  if (!test && (response.status === 402 || status === 402)) blockedUntil = Date.now() + 5 * 60_000;
  if (!response.ok || status < 200 || status >= 300) {
    console.warn("[String]", endpoint, {
      httpStatus: response.status,
      upstreamStatus: status
    });
    throw new Error((response.status === 402 || status === 402) ? "String credits unavailable (402)" : "String source unavailable");
  }
  if (test) return response;
  const body = await response.text();
  const checkedAt = new Date().toISOString();
  try {
    const parsed = JSON.parse(body);
    const empty = !parsed || parsed.extracted === false ||
      Object.values(parsed).some(value => Array.isArray(value) && value.length === 0);
    if (responseCache.size >= 200) responseCache.delete(responseCache.keys().next().value!);
    responseCache.set(key, { body, checkedAt, expires: Date.now() + (empty ? 5 : endpoint === "fetch" ? 15 : 360) * 60_000 });
  } catch { /* Do not cache non-JSON responses. */ }
  return new Response(body, { headers: { "Content-Type": "application/json", "x-lemonaid-checked-at": checkedAt } });
}

async function extract(url: string, properties: Record<string, object>, signal: AbortSignal) {
  const response = await request("fetch", { url, format: "json", jsonSchema: {
    type: "object", properties, required: Object.keys(properties),
  } }, signal);
  const data = await response.json();
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }



  if (!data || data.extracted === false) throw new Error("Source could not be read");
  return { ...data, _checkedAt: response.headers.get("x-lemonaid-checked-at") ?? new Date().toISOString() } as Record<string, unknown>;
}

const textList = (description: string) => ({ type: "array", items: { type: "string" }, description });

export async function readListing(url: URL, signal: AbortSignal) {
  const data = await extract(url.href, {
    address: { type: "string", description: "NYC street address and borough of this listed unit, without apartment number. Empty if missing." },
    lister: { type: "string", description: "Exact name of the person or business offering this unit. Empty if missing." },
    photos: textList("Up to two absolute HTTPS URLs of photos of this unit only. Omit logos and similar listings."),
  }, signal);
  if (typeof data.address !== "string" || !data.address.trim() || data.address.length > 200) throw new Error("No listing address");
  const photos = Array.isArray(data.photos) ? data.photos.flatMap(raw => {
    const photo = httpsUrl(raw);
    return photo ? [photo.href] : [];
  }) : [];
  return { address: data.address.trim(), lister: typeof data.lister === "string" ? data.lister.trim() : "",
    photos: [...new Set(photos)].slice(0, 2) };
}

export async function askingRent(zip: string, signal: AbortSignal) {
  const url = "https://www.realtor.com/apartments/" + zip;
  const data = await extract(url, { listings: {
    type: "array", description: "Distinct advertised units in ZIP " + zip + ". Use a single explicit monthly asking price per listing. Omit ranges, sale prices and fees. Return complete absolute HTTPS listing URLs copied from the page. Never abbreviate URLs, use ellipses, placeholders or invent URL paths. Omit listings without a complete URL.",
    items: { type: "object", properties: { url: { type: "string" }, zip: { type: "string" }, monthlyUsd: { type: "number" } },
      required: ["url", "zip", "monthlyUsd"] },
  } }, signal);
  const prices = new Map<string, number>();
  if (!Array.isArray(data.listings)) throw new Error("Missing listings");
  for (const item of data.listings) {
    const source = httpsUrl(item?.url);
    if (!source || !onSite(source, "realtor.com") || source.pathname === new URL(url).pathname ||
        item.zip !== zip || !individualRental(source, "realtor.com") || !validMonthlyRent(item.monthlyUsd)) continue;
    source.search = "";
    source.hash = "";
    prices.set(source.href, item.monthlyUsd);
  }
  const sorted = [...prices.values()].sort((a, b) => a - b);
  console.log("[Rent] ZIP", zip,
    "Extracted:", data.listings.length,
    "Accepted:", sorted.length);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return { medianUsd: (sorted[mid] + sorted[Math.floor((sorted.length - 1) / 2)]) / 2,
    sampleSize: sorted.length, sources: [...prices.keys()] };
}

export async function tenantQuotes(building: BuildingInfo, signal: AbortSignal) {
  const street = building.address.split(",")[0].trim();
  const res = await request("search", { query: 'site:openigloo.com "' + street + '" "' + building.borough + '" tenant reviews',
    engine: "brave", searchCount: 3 }, signal);
  const { results } = await res.json() as { results: { url?: string }[] };
  const source = results.map(result => httpsUrl(result.url)).find(url => url && onSite(url, "openigloo.com"));
  if (!source) return [];
  const data = await extract(source.href, {
    street: { type: "string", description: "The reviewed building's street address, without the borough." },
    borough: { type: "string", description: "The reviewed building's NYC borough." },
    quotes: textList("Up to two short verbatim excerpts from first-person tenant reviews of this building, without personal names or apartment numbers. Empty if none."),
  }, signal);
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  if (typeof data.street !== "string" || normalize(data.street) !== normalize(street) ||
      typeof data.borough !== "string" || normalize(data.borough) !== normalize(building.borough) ||
      !Array.isArray(data.quotes)) return [];
  return data.quotes.filter((q): q is string => typeof q === "string" && !!q.trim() && q.length <= 300)
    .slice(0, 2).map(text => ({ text, sourceUrl: source.href, site: "openigloo" }));
}

export async function reusedPhoto(photo: string, listing: URL, signal: AbortSignal) {
  const url = new URL("https://tineye.com/search");
  url.searchParams.set("url", photo);
  const data = await extract(url.href, { matchPages: textList("External pages explicitly listed as image matches in TinEye search results. Exclude navigation, ads and the search page.") }, signal);
  if (!Array.isArray(data.matchPages)) throw new Error("Missing image match results");
  return data.matchPages.some(raw => {
    const match = httpsUrl(raw);
    return match && !onSite(match, "tineye.com") && match.href !== photo &&
      (match.hostname !== listing.hostname || match.pathname !== listing.pathname);
  });
}


export type IndexedDiscussion = {
  title: string;
  summary: string;
  sourceUrl: string;
  site: string;
};

const normalized = (s: string) =>
  s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

export async function searchDiscussions(
  building: BuildingInfo,
  domain: string,
  signal: AbortSignal,
): Promise<IndexedDiscussion[]> {
  const street = building.address.split(",")[0].trim();
  const response = await request("search", {
    query: domain === "all"
      ? reputationQuery(building)
      : `site:${domain} "${street}" "${building.borough}" tenants reviews living management`,
    engine: "brave",
    searchCount: domain === "all" ? 10 : 5,
  }, signal);

  const data = await response.json();
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (!Array.isArray(data.results)) {
    throw new Error("Search results unavailable");
  }

  const address = normalized(street);
  const borough = normalized(building.borough);

  const results: IndexedDiscussion[] = [];

  for (const item of data.results) {
    const url = httpsUrl(item.url);
    if (!url) continue;
    const actualDomain = domain === "all"
      ? ["openigloo.com", "reddit.com", "facebook.com"].find(d => onSite(url, d))
      : domain;
    if (!actualDomain || !onSite(url, actualDomain)) continue;

    const title = typeof item.title === "string" ? item.title : "";
    const summary = typeof item.snippet === "string" ? item.snippet : "";

    const text = normalized(
      title + " " + summary + " " + safePath(url)
    );

    if (!(" " + text + " ").includes(" " + address + " ") ||
        !(" " + text + " ").includes(" " + borough + " ")) continue;

    if (!relevantDiscussion(actualDomain, title, summary, safePath(url))) continue;
    if (!summary.trim()) continue;

    url.hash = "";
    url.search = "";

    if (results.some(result => result.sourceUrl === url.href)) continue;

    results.push({
      title: title.slice(0, 180),
      summary: summary.slice(0, 500),
      sourceUrl: url.href,
      site: actualDomain,
    });
  }

  console.log("[Reputation] Accepted", results.map(r => ({
    site: r.site, title: r.title
  })));
  return results.slice(0, 8);
}

export async function searchRentalPrices(
  zip: string,
  domain: string,
  signal: AbortSignal,
) {
  const response = await request("search", {
    query: `site:${domain} apartments for rent NYC ${zip} monthly rent`,
    engine: "brave",
    searchCount: 6,
  }, signal);

  const data = await response.json();
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (!Array.isArray(data.results)) {
    throw new Error("Rental search unavailable");
  }

  const urls: URL[] = [];

  for (const item of data.results) {
    const url = httpsUrl(item.url);
    if (!url || !onSite(url, domain) || !individualRental(url, domain)) continue;
    url.search = "";
    url.hash = "";
    if (urls.some(u => u.href === url.href)) continue;
    urls.push(url);
  }

  const listings = await Promise.allSettled(
    urls.slice(0, 3).map(async url => {
      const item = await extract(url.href, {
        address: {
          type: "string",
          description: "Exact complete street address and unit number of one currently available rental. Empty if only a ZIP, neighborhood, city, or building-wide range is shown.",
        },
        zip: {
          type: "string",
          description: "ZIP code of this exact apartment",
        },
        monthlyUsd: {
          type: "number",
          description: "Explicit USD monthly asking rent for one currently available apartment. Return 0 for fees, nightly prices, ranges, sales, closed listings, or uncertain prices.",
        },
      }, signal);

      if (
        item.zip !== zip ||
        !validStreetAddress(item.address) ||
        !validMonthlyRent(item.monthlyUsd)
      ) return null;

      url.search = "";
      url.hash = "";

      return {
        address: item.address.trim(),
        monthlyUsd: item.monthlyUsd,
        source: url.href,
      };
    })
  );

  return listings.flatMap(result =>
    result.status === "fulfilled" && result.value ? [result.value] : []
  );
}


export async function buildingRentals(building: BuildingInfo, zip: string | null, signal: AbortSignal) {
  const street = building.address.split(",")[0].trim();
  const candidates: URL[] = [];
  const add = (raw: unknown) => {
    const url = httpsUrl(raw);
    if (!url) return;
    url.search = "";
    url.hash = "";
    if (!candidates.some(c => c.href === url.href)) candidates.push(url);
  };
  // A known official source is a shortcut, not a hardcoded rent or unit inventory.
  if (canonicalStreet(street) === "180 ashland pl" && building.borough.toLowerCase() === "brooklyn") {
    add("https://streeteasy.com/building/the-everly");
    add("https://rockrose.com/building/the-everly/");
  }
  const discover = async () => {
    const response = await request("search", {
      query: `"${street}" "${building.borough}" apartments for rent (site:streeteasy.com OR site:apartments.com OR site:zillow.com OR site:realtor.com OR site:redfin.com)`,
      engine: "brave", searchCount: 4,
    }, signal);
    const data = await response.json();
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
  if (process.env.ADDRESS_DEBUG === "1") {
    console.log("[String DATA]", JSON.stringify(data, null, 2).slice(0, 20000));
  }
    if (!Array.isArray(data.results)) throw new Error("Building search unavailable");
    for (const item of data.results) {
      const url = httpsUrl(item?.url);
      if (!url) continue;
      const domain = rentalSites.find(d => onSite(url, d));
      if (!domain) continue;
      if (
        (domain === "streeteasy.com" && /^\/building\/[^/]+\/?$/.test(url.pathname)) ||
        individualRental(url, domain)
      ) add(url.href);
    }
  };
  const get = async (url: URL) => {
    const data = await extract(url.href, {
      buildingName: { type: "string", description: "Exact property name, empty if absent." },
      street: { type: "string", description: "Exact street address of this property only, without city or unit." },
      borough: { type: "string", description: "NYC borough of this property." },
      zip: { type: "string", description: "ZIP of this property." },
      units: { type: "array", description: "Only individually identified currently advertised AVAILABLE rental units at this exact property. Exclude historical, closed, nearby and sale listings, aggregate floorplans, ranges and inferred prices. Return [] if unavailable. Do not guess unit numbers or prices.", items: {
        type: "object", properties: {
          unit: { type: "string", description: "Explicit apartment number." },
          street: { type: "string", description: "Street address of this unit, without apartment number." },
          bedrooms: { type: "integer", description: "Explicit bedroom count, studio=0, unknown=-1." },
          bathrooms: { type: "number", description: "Bathrooms, 0 if unknown." },
          monthlyUsd: { type: "number", description: "Explicit gross/base monthly asking rent USD, 0 if unknown. Never use net effective rent as base rent." },
          netEffectiveUsd: { type: "number", description: "Separately stated net effective monthly rent, 0 if unknown." },
          squareFeet: { type: "number", description: "Explicit square footage, 0 if unknown." },
          available: { type: "boolean", description: "True only for explicitly currently advertised available rental." },
        }, required: ["unit", "street", "bedrooms", "bathrooms", "monthlyUsd", "netEffectiveUsd", "squareFeet", "available"],
      } },
    }, signal);
    const result = validateBuildingRent(data, street, building.borough, zip, url.href, String(data._checkedAt));
    console.log("[Rent] Building", {
      source: url.href,
      extracted: Array.isArray(data.units) ? data.units.length : 0,
      accepted: result?.units.length ?? 0
    });
    return result;
  };
  if (!candidates.length) await discover();
  let attempted = 0;
  let failed = 0;
  let lastError: unknown;
  for (let i = 0; i < candidates.length && attempted < 2; i++) {
    signal.throwIfAborted();
    attempted++;
    try {
      const result = await get(candidates[i]);
      if (result) return result;
    } catch (error) { failed++; lastError = error; }
    // For the known official page, discover a fallback only if necessary.
    if (i === 0 && candidates.length === 1 && candidates[0].hostname === "theeverlybk.com") {
      await discover();
    }
  }
  if (attempted && attempted === failed) throw lastError;
  return null;
}


function reputationQuery(building: BuildingInfo) {
  const street = building.address.split(",")[0].trim();
  return `"${street}" "${building.borough}" (reviews OR tenants OR landlord OR maintenance OR living) (site:openigloo.com OR site:reddit.com OR site:facebook.com)`;
}

export type BuildingReputation = {
  sourceUrl: string;
  rating: number | null;
  reviewCount: number | null;
  management: string;
  concerns: string[];
  positives: string[];
  quotes: { text: string; sourceUrl: string; site: string }[];
};

export async function buildingReputation(
  building: BuildingInfo,
  discussions: IndexedDiscussion[],
  signal: AbortSignal,
): Promise<BuildingReputation | null> {
  const source = discussions.find(d => d.site === "openigloo.com");
  if (!source) return null;

  const url = httpsUrl(source.sourceUrl);
  if (!url || !onSite(url, "openigloo.com")) return null;

  const data = await extract(url.href, {
    street: {
      type: "string",
      description: "Exact street address of the reviewed building."
    },
    borough: {
      type: "string",
      description: "Exact NYC borough."
    },
    rating: {
      type: "number",
      description: "Explicit overall rating out of five. Return 0 if absent."
    },
    reviewCount: {
      type: "integer",
      description: "Explicit number of tenant reviews. Return -1 if unknown."
    },
    management: {
      type: "string",
      description: "Explicitly identified management company, otherwise empty."
    },
    concerns: textList("Up to five concerns explicitly expressed in published tenant reviews. Do not infer or invent concerns."),
    positives: textList("Up to five positive experiences explicitly expressed in tenant reviews. Do not invent."),
    quotes: textList("Up to two short verbatim tenant review excerpts, without personal names or unit numbers.")
  }, signal);

  const street = building.address.split(",")[0].trim();

  if (
    typeof data.street !== "string" ||
    canonicalStreet(data.street) !== canonicalStreet(street) ||
    typeof data.borough !== "string" ||
    data.borough.trim().toLowerCase() !== building.borough.toLowerCase()
  ) return null;

  const clean = (value: unknown): string[] =>
    Array.isArray(value)
      ? value.filter((x): x is string =>
          typeof x === "string" && !!x.trim() && x.length <= 300
        ).slice(0, 5)
      : [];

  return {
    sourceUrl: url.href,
    rating: typeof data.rating === "number" &&
      data.rating > 0 && data.rating <= 5 ? data.rating : null,
    reviewCount: typeof data.reviewCount === "number" &&
      Number.isInteger(data.reviewCount) &&
      data.reviewCount >= 0 ? data.reviewCount : null,
    management: typeof data.management === "string"
      ? data.management.slice(0, 160) : "",
    concerns: clean(data.concerns),
    positives: clean(data.positives),
    quotes: clean(data.quotes).slice(0, 2).map(text => ({
      text, sourceUrl: url.href, site: "openigloo"
    }))
  };
}
