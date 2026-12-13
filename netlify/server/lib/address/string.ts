import type { BuildingInfo } from "../../../../shared/contract.ts";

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

async function request(endpoint: "search" | "fetch", payload: object, signal: AbortSignal) {
  const response = await fetch("https://request.usestring.ai/v1/" + endpoint, {
    method: "POST", signal, headers: {
      Authorization: "Bearer " + process.env.STRING_API_KEY, "Content-Type": "application/json",
    }, body: JSON.stringify(payload),
  });
  const status = Number(response.headers.get("x-status-code") ?? 200);
  if (!response.ok || status < 200 || status >= 300) {
    console.warn("[String]", endpoint, {
      httpStatus: response.status,
      upstreamStatus: status
    });
    throw new Error("String source unavailable");
  }
  return response;
}

async function extract(url: string, properties: Record<string, object>, signal: AbortSignal) {
  const response = await request("fetch", { url, format: "json", jsonSchema: {
    type: "object", properties, required: Object.keys(properties),
  } }, signal);
  const data = await response.json();
  if (!data || data.extracted === false) throw new Error("Source could not be read");
  return data as Record<string, unknown>;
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
    type: "array", description: "Distinct advertised units in ZIP " + zip + ". Use a single explicit monthly asking price per listing. Omit ranges, sale prices and fees.",
    items: { type: "object", properties: { url: { type: "string" }, zip: { type: "string" }, monthlyUsd: { type: "number" } },
      required: ["url", "zip", "monthlyUsd"] },
  } }, signal);
  const prices = new Map<string, number>();
  if (!Array.isArray(data.listings)) throw new Error("Missing listings");
  for (const item of data.listings) {
    const source = httpsUrl(item?.url);
    if (!source || !onSite(source, "realtor.com") || source.pathname === new URL(url).pathname ||
        item.zip !== zip || !Number.isFinite(item.monthlyUsd) || item.monthlyUsd <= 0) continue;
    source.search = "";
    source.hash = "";
    prices.set(source.href, item.monthlyUsd);
  }
  const sorted = [...prices.values()].sort((a, b) => a - b);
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
    query: `site:${domain} "${street}" "${building.borough}"`,
    engine: "brave",
    searchCount: 5,
  }, signal);

  const data = await response.json();
  if (!Array.isArray(data.results)) {
    throw new Error("Search results unavailable");
  }

  const address = normalized(street);
  const borough = normalized(building.borough);

  const results: IndexedDiscussion[] = [];

  for (const item of data.results) {
    const url = httpsUrl(item.url);
    if (!url || !onSite(url, domain)) continue;

    const title = typeof item.title === "string" ? item.title : "";
    const summary = typeof item.snippet === "string" ? item.snippet : "";

    const text = normalized(
      title + " " + summary + " " + decodeURIComponent(url.pathname)
    );

    if (!text.includes(address) || !text.includes(borough)) continue;
    if (!summary.trim()) continue;

    results.push({
      title: title.slice(0, 180),
      summary: summary.slice(0, 500),
      sourceUrl: url.href,
      site: domain,
    });
  }

  return results.slice(0, 3);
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
  if (!Array.isArray(data.results)) {
    throw new Error("Rental search unavailable");
  }

  const urls: URL[] = [];

  for (const item of data.results) {
    const url = httpsUrl(item.url);
    if (!url || !onSite(url, domain)) continue;
    if (urls.some(u => u.href === url.href)) continue;
    urls.push(url);
  }

  const listings = await Promise.allSettled(
    urls.slice(0, 3).map(async url => {
      const item = await extract(url.href, {
        address: {
          type: "string",
          description: "Exact street address and apartment number of the advertised unit",
        },
        zip: {
          type: "string",
          description: "ZIP code of this exact apartment",
        },
        monthlyUsd: {
          type: "number",
          description: "Explicit monthly asking rent for one apartment. Return 0 for ranges, sales, or unavailable prices.",
        },
      }, signal);

      if (
        item.zip !== zip ||
        typeof item.address !== "string" ||
        !item.address.trim() ||
        typeof item.monthlyUsd !== "number" ||
        !Number.isFinite(item.monthlyUsd) ||
        item.monthlyUsd <= 0
      ) return null;

      url.search = "";
      url.hash = "";

      return {
        address: normalized(item.address),
        monthlyUsd: item.monthlyUsd,
        source: url.href,
      };
    })
  );

  return listings.flatMap(result =>
    result.status === "fulfilled" && result.value ? [result.value] : []
  );
}
