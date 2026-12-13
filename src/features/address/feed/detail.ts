/*
  What each source in the report's runLog found, as a small summary the live feed shows
  as a chip. stepDetail() reads the matching part of the /api/address report.
*/

/** One run-log row, as the report's runLog carries it. */
export type FeedStep = {
  site: string;
  code?: string;
  param?: string;
  demo?: boolean;
  savedAt?: string;
  ms: number;
  ok: boolean;
  empty?: boolean;
  reason?: string;
};

/** What one source found, small enough to send the moment it lands. Every field is optional. */
export type StepDetail = {
  /** Things found: listings, posts, quotes, nearby buildings, confirmed repairs. */
  count?: number;
  /** Open HPD violations (building history, nearby buildings). */
  open?: number;
  /** 311 complaints in the last 2 years (building history). */
  complaints?: number;
  /** Median days: complaint closure (history) or confirmed repairs (LemonAid). */
  medianDays?: number;
  medianUsd?: number;
  /** Lister vs deed owner (ACRIS). */
  match?: boolean;
  rating?: number;
  /** The building the address matched (or the listing named), so the map can fly early. */
  address?: string;
  bbl?: string;
  borough?: string;
  lat?: number;
  lon?: number;
  /** Nearby buildings with open violations: the map's dots. */
  points?: { lat: number; lon: number; open: number }[];
  sites?: string[];
};

const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const clean = (d: StepDetail): StepDetail | undefined => {
  const out = Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) as StepDetail;
  return Object.keys(out).length ? out : undefined;
};

/** The summary of what a source returned, by its run-log code. Unknown codes and empty values give nothing. */
export function stepDetail(code: string | undefined, value: unknown): StepDetail | undefined {
  if (value === null || value === undefined) return undefined;
  const o = obj(value);
  const list = Array.isArray(value) ? value : null;
  switch (code) {
    case "listing":
      return clean({ address: str(o?.address) });
    case "address":
      return clean({ address: str(o?.address), bbl: str(o?.bbl), borough: str(o?.borough), lat: num(o?.lat), lon: num(o?.lon) });
    case "history": {
      const cats = Array.isArray(o?.categories) ? (o.categories as { city?: { open_violations?: number; complaints_2y?: number } }[]) : [];
      const stats = obj(o?.cityRepairStats);
      return clean({
        open: cats.reduce((n, c) => n + (c.city?.open_violations ?? 0), 0),
        complaints: cats.reduce((n, c) => n + (c.city?.complaints_2y ?? 0), 0),
        medianDays: num(obj(stats?.complaints)?.medianDays),
      });
    }
    case "nearby": {
      const points = (list ?? []).flatMap((p) => {
        const q = obj(p);
        const lat = num(q?.lat), lon = num(q?.lon), open = num(q?.open);
        return lat !== undefined && lon !== undefined && open !== undefined ? [{ lat, lon, open }] : [];
      });
      if (!points.length) return undefined;
      return { count: points.length, open: points.reduce((n, p) => n + p.open, 0), points };
    }
    case "repairs": {
      const count = num(o?.confirmedRepairs) ?? 0;
      return count > 0 && !o?.demo ? clean({ count, medianDays: num(o?.medianDays) }) : undefined;
    }
    case "deed":
      return typeof value === "boolean" ? { match: value } : undefined;
    case "buildingRent": {
      const units = Array.isArray(o?.units) ? o.units.length : 0;
      return units ? { count: units } : undefined;
    }
    case "rent":
      return clean({ medianUsd: num(o?.medianUsd), count: num(o?.sampleSize) });
    case "reviewSearch":
    case "discussions":
    case "rentals":
      if (!list?.length) return undefined;
      return clean({ count: list.length, sites: [...new Set(list.map((d) => str(obj(d)?.site)).filter((s): s is string => !!s))] });
    case "quotes":
      if (list) return list.length ? { count: list.length } : undefined;
      // Building reputation: the review page's rating and the quotes read from it.
      return clean({ count: Array.isArray(o?.quotes) ? o.quotes.length || undefined : undefined, rating: num(o?.rating) });
    default:
      return undefined;
  }
}
