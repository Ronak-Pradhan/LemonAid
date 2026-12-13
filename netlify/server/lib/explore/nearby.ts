import { datasetUrl, nycJson } from "../nyc/client.ts";
import { fixture } from "../mock.ts";

/*
  Explore a neighborhood (tenant side): buildings around a point and how their
  owners handle city violations. HPD violations from the last 2 years, per
  building: how many were found and how many are still open. A building that
  closes almost everything it is cited for is "fixes problems"; one with many
  still open is "many open problems". Buildings with no violations at all are
  not in this dataset, which the screen says (usually good news).
  If NYC Open Data cannot be reached, a clearly labeled demo set answers instead.
*/
export type Kind = "good" | "mixed" | "bad";
export type NearbyBuilding = { bbl: string; address: string; lat: number; lon: number; total: number; open: number; kind: Kind };
export type ExploreResponse = { demo: boolean; buildings: NearbyBuilding[] };

const LAT = 0.004; // about 450 m north and south
const LON = 0.0055; // about 450 m east and west
const YEARS = 2;

type Row = { bbl?: string; housenumber?: string; streetname?: string; boro?: string; zip?: string; latitude?: string; longitude?: string; n?: string };

export function kindOf(total: number, open: number): Kind {
  if (total >= 3 && open / total <= 0.1) return "good";
  if (open >= 10 && open / total >= 0.4) return "bad";
  return "mixed";
}

function title(s: string) {
  return s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

/** Merges the "all violations" and "open violations" counts per building and picks what to show. */
export function summarize(all: Row[], open: Row[], lat: number, lon: number): NearbyBuilding[] {
  const openBy = new Map(open.map((r) => [r.bbl, Number(r.n) || 0]));
  const seen = new Set<string>();
  const out: NearbyBuilding[] = [];
  for (const r of all) {
    const total = Number(r.n);
    const la = Number(r.latitude);
    const lo = Number(r.longitude);
    if (!r.bbl || seen.has(r.bbl) || !Number.isSafeInteger(total) || total <= 0) continue;
    if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la - lat) > LAT || Math.abs(lo - lon) > LON) continue;
    seen.add(r.bbl);
    const o = Math.min(total, openBy.get(r.bbl) ?? 0);
    const street = [r.housenumber, r.streetname && title(r.streetname)].filter(Boolean).join(" ");
    const address = [street, r.boro && title(r.boro), r.zip].filter(Boolean).join(", ");
    out.push({ bbl: r.bbl, address, lat: la, lon: lo, total, open: o, kind: kindOf(total, o) });
  }
  const good = out.filter((b) => b.kind === "good").sort((a, b) => b.total - b.open - (a.total - a.open));
  const bad = out.filter((b) => b.kind === "bad").sort((a, b) => b.open - a.open);
  const mixed = out.filter((b) => b.kind === "mixed").sort((a, b) => a.open - b.open);
  return [...good.slice(0, 6), ...bad.slice(0, 4), ...mixed.slice(0, 4)];
}

async function grouped(where: string[]): Promise<Row[]> {
  const url = datasetUrl("wvxf-dwi5", {
    $select: "bbl,housenumber,streetname,boro,zip,latitude,longitude,count(*) as n",
    $where: where.join(" AND "),
    $group: "bbl,housenumber,streetname,boro,zip,latitude,longitude",
    $order: "n DESC",
    $limit: "400",
  });
  return nycJson<Row[]>(url);
}

export async function exploreNearby(lat: number, lon: number, now = new Date()): Promise<ExploreResponse> {
  const since = new Date(now.getTime() - YEARS * 365 * 86_400_000).toISOString().slice(0, 10);
  const box = [
    // HPD stores coordinates as text; negative longitudes compare in reverse.
    `latitude between '${(lat - LAT).toFixed(6)}' and '${(lat + LAT).toFixed(6)}'`,
    `longitude between '${(lon + LON).toFixed(6)}' and '${(lon - LON).toFixed(6)}'`,
    `inspectiondate > '${since}'`,
  ];
  try {
    const [all, open] = await Promise.all([grouped(box), grouped([...box, "violationstatus='Open'"])]);
    return { demo: false, buildings: summarize(all, open, lat, lon) };
  } catch {
    const demo = fixture<{ center: { lat: number; lon: number }; buildings: Omit<NearbyBuilding, "kind">[] }>("explore/demo.json");
    // The demo set is placed around wherever the person tapped, so the map still reads.
    const dLat = lat - demo.center.lat;
    const dLon = lon - demo.center.lon;
    return {
      demo: true,
      buildings: demo.buildings.map((b) => ({ ...b, lat: b.lat + dLat, lon: b.lon + dLon, kind: kindOf(b.total, b.open) })),
    };
  }
}
