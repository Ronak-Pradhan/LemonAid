import type { AddressReport } from "../../address/types.ts";
import addr260 from "../fixtures/address-260-ocean.json";
import zillowEagle from "../fixtures/address-zillow-eagle-and-west.json";

/*
  Scripted String run trace for the /lab/stringlog prototypes.

  Every step below is derived from a real /api/address response (the two fixtures):
  one step per runLog row, with the finding taken from the matching field of the
  response. Nothing is invented: where the response does not say what was searched,
  the caption states the intent, and only domains are shown, never URL paths.

  The real build can stream this same TraceStep shape from the server (one event per
  step as each source finishes) and the three prototype UIs will play it unchanged.
*/

export type CardId = "building" | "city" | "repairs" | "rent" | "tenants" | "checks";

/** Who did the work: String on the open web, the city's own open data, or our database. */
export type Source = "string" | "city" | "lemonaid";

export type Finding = {
  card: CardId;
  /** Short chip text that lifts out of the source and lands in the card. */
  text: string;
  /** Verbatim words from the source (shown in quote marks). */
  quote?: boolean;
};

export type TraceStep = {
  id: string;
  /** Display name of the site or dataset. */
  site: string;
  /** Domain only (never a path), for the favicon-style chip and the URL bar. */
  domain: string;
  by: Source;
  action: "search" | "read" | "extract" | "skip";
  /** What String is trying to do here, phrased as intent. */
  caption: string;
  outcome: "found" | "empty" | "failed";
  /** One line once the step finishes ("Found 26 asking rents", "Nothing listed for this building"). */
  result: string;
  findings: Finding[];
  /** Verbatim lines from the response that the source itself showed (titles, quotes, record rows). */
  evidence?: string[];
  /** Why it moves on, in a quieter voice. */
  next?: string;
  /** Recorded replay of an earlier live run (the response's runLog marks it demo). */
  demo?: boolean;
  /** Real duration of this source in the recorded run. */
  ms: number;
};

export type RunTrace = {
  id: "address" | "zillow";
  label: string;
  input: string;
  building: { lat: number; lon: number; label: string; bbl: string };
  violations: AddressReport["nearbyViolations"];
  steps: TraceStep[];
  /** What a card says when no step filled it. */
  emptyCards: Partial<Record<CardId, string>>;
};

type Row = AddressReport["runLog"][number];

const n = (v: number) => new Intl.NumberFormat("en-US").format(v);
const usd = (v: number) => "$" + n(Math.round(v));
const title = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const street = (r: AddressReport) => title(r.building.address.split(",")[0]);
const firstWords = (text: string, words = 7) => {
  const w = text.replace(/^\[[^\]]+\]\s*/, "").split(/\s+/);
  return w.slice(0, words).join(" ").replace(/[,.;:]$/, "") + (w.length > words ? "..." : "");
};
/** "However, tenants express frustration with high rents, ..." -> "Tenants express frustration with high rents". */
const firstClause = (text: string) =>
  text.replace(/^However,\s*/, "").split(/,|\.\s/)[0].replace(/\.$/, "").replace(/^\w/, (c) => c.toUpperCase());
const zipOf = (r: AddressReport, input: string) => {
  const fromSources = r.rent?.sources.map((u) => /_(\d{5})_/.exec(u)?.[1]).find(Boolean);
  return fromSources ?? /\b(1\d{4})\b/.exec(input)?.[1] ?? null;
};
const findRow = (r: AddressReport, test: (row: Row) => boolean) => r.runLog.filter(test);

/** Order the story is told in: listing first, then city records, then String's web search. */
const ORDER = ["listing", "address", "history", "deed", "nearby", "repairs", "photos", "discussions", "reputation", "availability", "rent", "quotes"] as const;
type Kind = (typeof ORDER)[number];

function kindOf(row: Row): Kind | null {
  if (row.code === "listing") return "listing";
  if (row.code === "address") return "address";
  if (row.code === "history") return "history";
  if (row.code === "deed") return "deed";
  if (row.code === "nearby") return "nearby";
  if (row.code === "repairs") return "repairs";
  if (row.code === "photos") return "photos";
  if (row.code === "quotes" || /quotes|openigloo reviews/i.test(row.site)) return "quotes";
  if (/Openigloo \/ Reddit/.test(row.site)) return "discussions";
  if (row.site === "Building reputation") return "reputation";
  if (row.site === "Exact building availability") return "availability";
  if (/asking rents/i.test(row.site)) return "rent";
  return null;
}

export function buildTrace(id: RunTrace["id"], label: string, input: string, r: AddressReport): RunTrace {
  const addr = street(r);
  const zip = zipOf(r, input);
  const open311 = r.city.timeline.filter((e) => e.source === "311").length;
  const stats = r.cityRepairStats;
  const nearbyOpen = r.nearbyViolations.reduce((a, v) => a + v.open, 0);
  const openigloo = r.discussions?.find((d) => d.site === "openigloo.com");
  const photosChecked = findRow(r, (row) => row.code === "photos").length;

  const make: Record<Kind, (rows: Row[]) => Omit<TraceStep, "id" | "ms" | "demo"> | null> = {
    listing: ([row]) => ({
      site: "Zillow listing", domain: "zillow.com", by: "string", action: "extract",
      caption: "Reading the listing for its street address, lister and photos",
      outcome: row.ok ? "found" : "failed",
      result: row.ok ? `Listing is for ${addr}, ${r.building.borough}` : "Could not read the listing",
      findings: row.ok ? [{ card: "building", text: `${addr}, ${r.building.borough}` }] : [],
      next: "Got the street address. Matching it to a city building.",
    }),
    address: () => ({
      site: "NYC Planning GeoSearch", domain: "planninglabs.nyc", by: "city", action: "search",
      caption: `Matching ${addr} to a city building record`,
      outcome: "found",
      result: `Tax lot ${r.building.bbl} in ${r.building.borough}`,
      findings: [{ card: "building", text: `Tax lot ${r.building.bbl}` }],
      evidence: [r.building.address],
      next: "Building found. Pulling its city records.",
    }),
    history: () => ({
      site: "HPD and 311 records", domain: "data.cityofnewyork.us", by: "city", action: "read",
      caption: "Reading HPD violations and 311 complaints for this building",
      outcome: "found",
      result: `${n(stats?.openViolations ?? 0)} open violations, ${n(open311)} complaints to 311`,
      findings: [
        { card: "city", text: `${n(stats?.openViolations ?? 0)} open HPD violations` },
        ...(stats?.complaints ? [{ card: "repairs" as const, text: `Complaints closed in ${stats.complaints.medianDays} days (median)` }] : []),
      ],
      evidence: r.city.timeline.slice(0, 4).map((e) => `${e.date}  ${e.source === "311" ? "311" : "HPD"}  ${e.text}`),
      next: r.scamFlags.listerMatchesDeedOwner !== null ? "Checking who owns the building on the deed." : "Now the blocks around it.",
    }),
    deed: ([row]) => ({
      site: "ACRIS deed records", domain: "data.cityofnewyork.us", by: "city", action: "read",
      caption: "Comparing the listing's lister with the deed owner in city records",
      outcome: row.ok ? "found" : "failed",
      result: r.scamFlags.listerMatchesDeedOwner === false ? "Lister is not the deed owner on record" : "Lister matches the deed owner",
      findings: r.scamFlags.listerMatchesDeedOwner === false ? [{ card: "checks", text: "Lister is not the deed owner" }] : [],
      next: "Now the blocks around it.",
    }),
    nearby: () => ({
      site: "HPD nearby violations", domain: "data.cityofnewyork.us", by: "city", action: "read",
      caption: "Counting open HPD violations on nearby buildings",
      outcome: "found",
      result: `${n(nearbyOpen)} open violations across ${r.nearbyViolations.length} nearby buildings`,
      findings: [{ card: "city", text: `${n(nearbyOpen)} open nearby, ${r.nearbyViolations.length} buildings` }],
      next: "City records done. Checking repairs tenants confirmed with LemonAid.",
    }),
    repairs: () => ({
      site: "LemonAid repair records", domain: "lemonaid", by: "lemonaid", action: "read",
      caption: "Looking for repairs confirmed by tenants through LemonAid",
      outcome: r.repairSpeed.confirmedRepairs > 0 ? "found" : "empty",
      result: r.repairSpeed.confirmedRepairs > 0 ? `${r.repairSpeed.confirmedRepairs} confirmed repairs` : "No confirmed repairs here yet",
      findings: [],
      next: stats?.complaints ? `Keeping the city's repair time instead. Now the open web.` : "Now the open web.",
    }),
    photos: (rows) => ({
      site: "TinEye reverse image search", domain: "tineye.com", by: "string", action: "search",
      caption: `Checking whether the ${photosChecked} listing photos appear elsewhere online`,
      outcome: r.scamFlags.reusedPhotoUrls.length ? "found" : rows.every((x) => x.ok) ? "empty" : "failed",
      result: r.scamFlags.reusedPhotoUrls.length
        ? `${r.scamFlags.reusedPhotoUrls.length} of ${photosChecked} photos ${r.scamFlags.reusedPhotoUrls.length === 1 ? "appears" : "appear"} on other sites too`
        : "No copies found elsewhere",
      findings: r.scamFlags.reusedPhotoUrls.length
        ? [{ card: "checks", text: `${r.scamFlags.reusedPhotoUrls.length} of ${photosChecked} photos reused online` }] : [],
      next: "Now, what tenants say about the building.",
    }),
    discussions: ([row]) => ({
      site: "openigloo, Reddit, Facebook", domain: "openigloo.com", by: "string", action: "search",
      caption: `Looking for tenant reviews of ${addr} on openigloo, Reddit and Facebook`,
      outcome: openigloo ? "found" : row.ok ? "empty" : "failed",
      result: openigloo ? "Found the building's page on openigloo.com" : "No tenant posts found",
      findings: openigloo ? [{ card: "tenants", text: firstClause(openigloo.summary) }] : [],
      evidence: openigloo ? [openigloo.title, openigloo.summary] : undefined,
      next: openigloo ? "Opening the openigloo page to read the reviews." : "Trying listing sites next.",
    }),
    reputation: ([row]) => ({
      site: "openigloo.com", domain: "openigloo.com", by: "string", action: "extract",
      caption: "Reading the review page for rating, management and concerns",
      outcome: row.ok ? "found" : "failed",
      result: row.ok ? "Read the review page" : "The page did not load this time",
      findings: [],
      next: `Moving on: open units at ${addr} on listing sites.`,
    }),
    availability: ([row]) => ({
      site: "StreetEasy, Zillow, Realtor.com, Apartments.com, Redfin", domain: "streeteasy.com", by: "string", action: "search",
      caption: `Looking for open units at ${addr} on five listing sites`,
      outcome: row.empty ? "empty" : row.ok ? "found" : "failed",
      result: row.empty ? "Nothing listed for this building right now" : row.ok ? "Found open units" : "Search did not finish",
      findings: [],
      next: zip ? `No asking rents listed here. Trying realtor.com for ZIP ${zip}.` : "No asking rents listed here. Trying realtor.com nearby.",
    }),
    rent: ([row]) => ({
      site: "Realtor.com", domain: "realtor.com", by: "string", action: "extract",
      caption: zip ? `Reading asking rents in ZIP ${zip}` : "Reading asking rents around the building",
      outcome: r.rent ? "found" : row.ok ? "empty" : "failed",
      result: r.rent ? `${r.rent.sampleSize} asking rents, median ${usd(r.rent.medianUsd)} a month` : "No usable asking rents came back",
      findings: r.rent ? [{ card: "rent", text: `Median ${usd(r.rent.medianUsd)} a month (${r.rent.sampleSize} listings)` }] : [],
      next: r.quotes.length ? "Last stop: short quotes from tenants." : undefined,
    }),
    quotes: () => ({
      site: "openigloo.com", domain: "openigloo.com", by: "string", action: "extract",
      caption: "Pulling short tenant quotes from openigloo.com",
      outcome: r.quotes.length ? "found" : "empty",
      result: r.quotes.length ? `${r.quotes.length} tenant quotes` : "No quotes found",
      evidence: r.quotes.map((q) => q.text),
      findings: r.quotes.slice(-1).map((q) => ({ card: "tenants" as const, text: firstWords(q.text), quote: true })),
    }),
  };

  const steps: TraceStep[] = [];
  for (const kind of ORDER) {
    const rows = r.runLog.filter((row) => kindOf(row) === kind);
    if (!rows.length) continue;
    const step = make[kind](rows);
    if (!step) continue;
    steps.push({
      ...step,
      id: kind,
      // Parallel rows of one kind (two photos) ran side by side: the slower one sets the time.
      ms: Math.max(...rows.map((x) => x.ms)),
      ...(rows.some((x) => x.demo) ? { demo: true } : {}),
    });
  }
  // The last step has nowhere to go next.
  const last = steps.at(-1);
  if (last) last.next = undefined;

  return {
    id, label, input, steps,
    building: { lat: r.building.lat, lon: r.building.lon, label: `${addr}, ${r.building.borough}`, bbl: r.building.bbl },
    violations: r.nearbyViolations,
    emptyCards: {
      rent: "No asking rents found nearby",
      tenants: "No tenant posts found",
      checks: r.scamFlags.listerMatchesDeedOwner === null && !photosChecked ? "Paste a listing link to check photos and owner" : "No warning signs found",
      repairs: "No repair times on record",
    },
  };
}

export const TRACES: Record<RunTrace["id"], RunTrace> = {
  address: buildTrace("address", "Address", "260 Ocean Parkway, Brooklyn, NY 11218", addr260 as unknown as AddressReport),
  zillow: buildTrace("zillow", "Zillow link", "https://www.zillow.com/apartments/brooklyn-ny/eagle-and-west/Ch69z5/", zillowEagle as unknown as AddressReport),
};

export const CARD_META: Record<CardId, { title: string }> = {
  building: { title: "Building" },
  city: { title: "City records" },
  repairs: { title: "Repair times" },
  rent: { title: "Asking rent" },
  tenants: { title: "Tenants say" },
  checks: { title: "Listing checks" },
};

export const CARD_ORDER: CardId[] = ["building", "city", "repairs", "rent", "tenants", "checks"];
