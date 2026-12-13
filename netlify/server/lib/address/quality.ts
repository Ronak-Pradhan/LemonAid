export function validMonthlyRent(value: unknown): value is number {
  // Conservative market-rate screening, not a legal rent minimum.
  return typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 300 &&
    value <= 100_000;
}

export function validStreetAddress(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const address = value.trim();

  return address.length <= 250 &&
    /^\d{1,5}[a-z]?(?:-\d{1,5})?\s+[a-z0-9]/i.test(address) &&
    /\b(street|st|avenue|ave|av|road|rd|place|pl|parkway|pkwy|boulevard|blvd|drive|dr|lane|ln|court|ct|terrace|ter|way|broadway|walk|circle|cir|square|sq|highway|hwy)\b/i.test(address);
}

export function individualRental(url: URL, domain: string): boolean {
  const p = url.pathname.toLowerCase();

  switch (domain) {
    case "streeteasy.com":
      return /^\/rental\/[^/]+\/?$/.test(p) ||
        /^\/building\/[^/]+\/[^/]+\/?$/.test(p);

    case "zillow.com":
      return /^\/homedetails\/.+\/\d+_zpid\/?$/.test(p);

    case "apartments.com":
      return /^\/[^/]+\/[a-z0-9]{6,12}\/?$/.test(p);

    case "redfin.com":
      return /\/home\/\d+\/?$/.test(p) ||
        /\/unit-\d+[^/]*\/apartment\/\d+\/?$/.test(p);

    case "realtor.com":
      return /^\/rentals\/details\/[^/]+\/?$/.test(p) ||
        /^\/realestateandhomes-detail\/[^/]+\/?$/.test(p);

    default:
      return false;
  }
}

export function safePath(url: URL): string {
  try {
    return decodeURIComponent(url.pathname);
  } catch {
    return url.pathname;
  }
}

export function relevantDiscussion(
  domain: string,
  title: string,
  summary: string,
  path: string,
): boolean {
  const text = title + " " + summary;

  if (/\b(block party|concert|festival|music video|grand opening|giveaway|nightclub|architectureporn)\b/i.test(text + " " + path)) {
    return false;
  }

  if (/\b(no longer available|listing closed|apartment sold)\b/i.test(text)) {
    return false;
  }

  if (domain === "openigloo.com") {
    return /^\/(?:nyc buildings|building\/nyc)\//i.test(path);
  }

  if (domain === "reddit.com" && !/\/r\//i.test(path)) {
    return false;
  }

  return /\b(tenant|resident|renters?|landlord|management|maintenance|repair|repairs|mold|pests|noise|leak|leaks|rent|lease|living|lived|reviews?|rating|recommend|transit|doorman|amenities|building management|high rises?)\b/i.test(text);
}
