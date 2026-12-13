import { stepDetail, type FeedStep, type StepDetail } from "./detail.ts";
import { formatCurrency, formatNumber, intlLocale } from "../../../lib/locale.ts";
import { plural, prettyAddress } from "../format.ts";
import type { AddressReport } from "../types.ts";

/*
  The live feed's model: one item per source in the report's runLog, in run order.
  Everything on screen is a pure function of the items and t (ms since the run began), so
  the feed, the phone sheet and the result tiles stay in step without sharing a timer.

  The runLog arrives all at once with the report, so pacing plays it back: rows appear
  `appearGap` ms apart, each shows at least `minSearch` ms of Searching, and outcomes land
  at least `revealGap` ms apart. Reduced motion: no pacing, every row in order at once.
*/

type T = (key: string) => string;

/** Who did the work: String on the open web, NYC Open Data, or LemonAid's own records. */
export type Source = "string" | "city" | "lemonaid";
/** Where a finding lands: the map, or one of the five result cards. */
export type CardId = "map" | "repairs" | "scam" | "city" | "rent" | "quotes";
export type Outcome = "found" | "empty" | "failed";

export type Item = {
  id: number;
  site: string;
  code?: string;
  /** t the row appears (Searching). */
  appear: number;
  /** t its outcome shows, once the server sent it. */
  reveal?: number;
  step?: FeedStep;
  detail?: StepDetail;
};

export type FeedState = { items: Item[]; lastAppear: number; lastReveal: number };
export type Pace = { appearGap: number; minSearch: number; revealGap: number };

export const EMPTY_FEED: FeedState = { items: [], lastAppear: -Infinity, lastReveal: -Infinity };
/** Plays a run of n sources in about 10 s: roughly 1 s per source. */
export function livePace(n: number): Pace {
  const gap = Math.round(Math.min(1300, Math.max(700, 8_500 / Math.max(1, n))));
  return { appearGap: gap, minSearch: Math.round(gap * 0.6), revealGap: gap };
}
export const NO_PACE: Pace = { appearGap: 0, minSearch: 0, revealGap: 0 };

/** A chip lifts off this long after the outcome shows, flies for FLY_MS, and the next chip of the same row leaves CHIP_GAP later. */
export const LIFT_MS = 420;
export const FLY_MS = 820;
export const CHIP_GAP = 260;

/** One source starting, or finishing with its run-log row and finding. */
export type StepEvent =
  | { type: "start"; id: number; site: string; code?: string }
  | { type: "step"; id: number; step: FeedStep; detail?: StepDetail };

/** Adds one server event, arriving at t = `at`. */
export function applyEvent(state: FeedState, event: StepEvent, at: number, pace: Pace): FeedState {
  if (event.type === "start") {
    if (state.items.some((i) => i.id === event.id)) return state;
    const appear = Math.max(at, state.lastAppear + pace.appearGap);
    return { ...state, lastAppear: appear, items: [...state.items, { id: event.id, site: event.site, code: event.code, appear }] };
  }
  let item = state.items.find((i) => i.id === event.id);
  let lastAppear = state.lastAppear;
  let items = state.items;
  if (!item) {
    // A finish without its start (should not happen): show it as it lands.
    const appear = Math.max(at, state.lastAppear + pace.appearGap);
    lastAppear = appear;
    item = { id: event.id, site: event.step.site, code: event.step.code, appear };
    items = [...items, item];
  }
  if (item.step) return state;
  const reveal = Math.max(at, item.appear + pace.minSearch, state.lastReveal + pace.revealGap);
  const done: Item = { ...item, step: event.step, detail: event.detail, reveal };
  return { lastAppear, lastReveal: reveal, items: items.map((i) => (i.id === done.id ? done : i)) };
}

/** Rows to show at t: finished ones in the order they finished, then the ones still searching. */
export function visibleItems(items: Item[], t: number) {
  const shown = items.filter((i) => t >= i.appear);
  const done = shown.filter((i) => i.reveal !== undefined && t >= i.reveal).sort((a, b) => a.reveal! - b.reveal!);
  const pending = shown.filter((i) => i.reveal === undefined || t < i.reveal);
  return { done, pending };
}

/** The events to play from a finished report's runLog. */
export function replayEvents(report: AddressReport): StepEvent[] {
  return report.runLog.flatMap((step, id) => {
    const code = codeOf(step);
    const detail = step.ok && !step.empty ? stepDetail(code, valueFromReport(code, step, report)) : undefined;
    return [
      { type: "start", id, site: step.site, ...(code ? { code } : {}) },
      { type: "step", id, step, ...(detail ? { detail } : {}) },
    ] satisfies StepEvent[];
  });
}

/** What a source returned, read back from the report, so stepDetail() gives the live finding. */
function valueFromReport(code: string | undefined, step: FeedStep, r: AddressReport): unknown {
  switch (code) {
    case "listing":
    case "address":
      return r.building;
    case "history":
      return { categories: r.city.categories, cityRepairStats: r.cityRepairStats };
    case "nearby":
      return r.nearbyViolations;
    case "repairs":
      return r.repairSpeed;
    case "deed":
      return r.scamFlags.listerMatchesDeedOwner;
    case "buildingRent":
      return r.buildingRent;
    case "rent":
      return r.rent;
    case "reviewSearch":
      return r.discussions;
    case "quotes":
      return step.site === "Building reputation" ? r.reputation : r.quotes;
    default:
      return null;
  }
}

/** Older reports carry only the English label; newer ones a code too. */
const LEGACY: [RegExp, string][] = [
  [/^Listing/, "listing"], [/^NYC address$/, "address"], [/^Building history$/, "history"], [/^HPD nearby violations$/, "nearby"],
  [/^LemonAid repair records$/, "repairs"], [/^ACRIS deed$/, "deed"], [/^Exact building availability$/, "buildingRent"],
  [/^Openigloo \/ Reddit \/ Facebook search$/, "reviewSearch"], [/^Building reputation$/, "quotes"], [/ indexed search$/, "discussions"],
  [/ rental search$/, "rentals"], [/asking rents/i, "rent"], [/quotes|reviews/i, "quotes"],
];
export const codeOf = (s: { site: string; code?: string }) => s.code ?? LEGACY.find(([re]) => re.test(s.site))?.[1];

const CITY = new Set(["address", "history", "nearby", "deed"]);
export const sourceOf = (code?: string): Source => (code === "repairs" ? "lemonaid" : code && CITY.has(code) ? "city" : "string");

/** A saved copy replayed instead of a live read (no String key, or the live source failed). */
export const isSaved = (s?: FeedStep) => !!s && (!!s.demo || s.site.endsWith(" - demo data"));

/** Sources whose finding is the detail itself: no detail means nothing was there. */
const NEEDS_DETAIL = new Set(["nearby", "repairs", "deed", "buildingRent", "rent", "reviewSearch", "discussions", "rentals", "quotes"]);
export function outcomeOf(item: Item): Outcome | null {
  const s = item.step;
  if (!s) return null;
  if (!s.ok) return "failed";
  if (s.empty || (!item.detail && NEEDS_DETAIL.has(codeOf(item) ?? ""))) return "empty";
  return "found";
}

/** Domain shown on the site chip (a letter, never a copied logo). */
export function domainOf(item: Item, query: string) {
  const code = codeOf(item);
  if (code === "listing") {
    try {
      return new URL(query).hostname.replace(/^www\./, "");
    } catch {
      return "listing";
    }
  }
  if (code === "rent") return "realtor.com";
  if (code === "buildingRent") return "streeteasy.com";
  if (code === "reviewSearch" || code === "quotes") return "openigloo.com";
  return item.site;
}

const param = (item: Item, query: string) => item.step?.param ?? /^(\S+) (indexed|rental) search$/.exec(item.site)?.[1] ?? domainOf(item, query);

/** The row's name in the reader's language. */
export function siteLabel(t: T, item: Item, query: string) {
  const code = codeOf(item);
  const key = `feed.site.${code}`;
  const label = code ? t(key) : key;
  if (label !== key) return label.replace("{site}", param(item, query));
  return item.site.replace(/ - demo data$/, "");
}

/** What the source is trying to do, as intent ("Reading asking rents in this ZIP code"). */
export function captionOf(t: T, item: Item, query: string) {
  const code = codeOf(item);
  const key = `feed.do.${code}`;
  const text = code ? t(key) : key;
  return text !== key ? text : t("feed.do.other").replace("{site}", siteLabel(t, item, query));
}

export type Finding = { card: CardId; text: string };

/** The chips that fly into the map and the cards, from the real finding. */
export function findingsOf(t: T, lang: string, item: Item): Finding[] {
  const d = item.detail;
  if (!d || outcomeOf(item) !== "found") return [];
  const n = (key: string, v: number) => plural(t, lang, key, v);
  switch (codeOf(item)) {
    case "listing":
    case "address":
      return d.address ? [{ card: "map", text: prettyAddress(d.address) }] : [];
    case "history": {
      const out: Finding[] = [];
      if (d.open !== undefined) out.push({ card: "city", text: n("feed.find.open", d.open) });
      if (d.medianDays !== undefined) out.push({ card: "repairs", text: t("feed.find.closure").replace("{n}", formatNumber(Math.round(d.medianDays), lang)) });
      return out;
    }
    case "nearby":
      return d.count ? [{ card: "map", text: n("feed.find.nearby", d.count) }] : [];
    case "repairs":
      return d.count ? [{ card: "repairs", text: n("feed.find.repairs", d.count) }] : [];
    case "deed":
      return d.match === undefined ? [] : [{ card: "scam", text: t(d.match ? "feed.find.owner" : "feed.find.notOwner") }];
    case "buildingRent":
      return d.count ? [{ card: "rent", text: n("feed.find.units", d.count) }] : [];
    case "rent":
      return d.medianUsd ? [{ card: "rent", text: t("feed.find.rent").replace("{amount}", formatCurrency(d.medianUsd, lang, 0)) }] : [];
    case "reviewSearch":
    case "discussions":
      return d.count ? [{ card: "quotes", text: n("feed.find.pages", d.count) }] : [];
    case "rentals":
      return d.count ? [{ card: "rent", text: n("feed.find.rentals", d.count) }] : [];
    case "quotes":
      if (d.rating) return [{ card: "quotes", text: t("feed.find.rating").replace("{rating}", formatNumber(d.rating, lang)) }];
      return d.count ? [{ card: "quotes", text: n("feed.find.quotes", d.count) }] : [];
    default:
      return [];
  }
}

/** One quiet line on why the run moves on, from the real outcome. */
export function nextLine(t: T, item: Item): string {
  const outcome = outcomeOf(item);
  if (outcome === "failed") return t("feed.next.failed");
  if (outcome === "empty") return t("feed.next.empty");
  if (isSaved(item.step)) return t("feed.next.saved");
  const code = codeOf(item);
  if (code === "deed") return t(item.detail?.match ? "feed.next.deedMatch" : "feed.next.deedMismatch");
  const key = `feed.next.${code}`;
  const text = t(key);
  return text === key ? "" : text;
}

/** Time a row took, in the reader's units. */
export function duration(t: T, lang: string, ms: number) {
  if (ms < 100) return t("addr.runlog.instant");
  return new Intl.NumberFormat(intlLocale(lang), { style: "unit", unit: "second", unitDisplay: "short", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000);
}

/** The server's English failure reasons, in the reader's language. */
const REASONS: Record<string, string> = { "String credits unavailable": "addr.runlog.credits", "Request budget reached": "addr.runlog.budget" };
export const reasonText = (t: T, reason?: string) => (reason && REASONS[reason] ? t(REASONS[reason]) : undefined);

/** Every chip with its lift-off and landing time. */
export type Landing = Finding & { item: Item; idx: number; lift: number; land: number };
export function landingsOf(t: T, lang: string, items: Item[]): Landing[] {
  return items.flatMap((item) =>
    item.reveal === undefined
      ? []
      : findingsOf(t, lang, item).map((f, idx) => {
          const lift = item.reveal! + LIFT_MS + idx * CHIP_GAP;
          return { ...f, item, idx, lift, land: lift + FLY_MS };
        }),
  );
}

/** t by which every outcome has shown and every chip has landed. */
export function settleTime(items: Item[], landings: Landing[]) {
  return Math.max(0, ...items.map((i) => i.reveal ?? 0), ...landings.map((l) => l.land));
}
