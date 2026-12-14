/*
  NYC Building Footprints (NYC Open Data, DoITT): every building in the city as
  its own polygon, with roof height and year built. The textured buildings around
  the searched address are drawn from it, because the map's vector tiles merge
  same-height buildings into one shape and clip them at tile edges, which leaves
  no single building to put windows on.
  https://data.cityofnewyork.us/Housing-Development/Building-Footprints/5zhs-2jue
*/
export const FOOTPRINTS_URL = "https://data.cityofnewyork.us/resource/5zhs-2jue.json";

/** Wall finishes the shader knows (the numbers are its material ids); lemon is the searched building. */
export const MATERIAL = { brick: 0, brownstone: 1, limestone: 2, glass: 3, buffBrick: 4, lemon: 5 } as const;
export type Material = (typeof MATERIAL)[keyof typeof MATERIAL];

export type LngLat = [lon: number, lat: number];
export type Footprint = {
  id: string;
  /** Outer ring first, then holes; lon/lat, closed or open. */
  rings: LngLat[][];
  /** Roof height above the ground, meters. */
  height: number;
  year: number | null;
  material: Material;
  /** Stable 0..1 per building: picks shades and small variations in the shader. */
  seed: number;
};

type Row = {
  the_geom?: { type: string; coordinates: unknown };
  bin?: string;
  doitt_id?: string;
  height_roof?: string;
  construction_year?: string;
  feature_code?: string;
};

const FEET = 0.3048;
/** Sheds, kiosks and canopies under this stay flat. */
const MIN_HEIGHT_M = 2.5;
/** Building (2100), under construction (5100), garage (5110). Skybridges, canopies and the rest hang in the air or are not buildings. */
const BUILDING_CODES = new Set(["2100", "5100", "5110"]);

/** Every footprint within `radius` meters of the point, parsed. Throws on a network or HTTP error. */
export async function fetchFootprints(lat: number, lon: number, radius: number, signal?: AbortSignal): Promise<Footprint[]> {
  const where = `within_circle(the_geom, ${lat.toFixed(6)}, ${lon.toFixed(6)}, ${Math.round(radius)}) AND height_roof > ${Math.floor(MIN_HEIGHT_M / FEET)}`;
  const params = new URLSearchParams({
    $select: "the_geom,bin,doitt_id,height_roof,construction_year,feature_code",
    $where: where,
    $limit: "12000",
  });
  const res = await fetch(`${FOOTPRINTS_URL}?${params}`, { signal });
  if (!res.ok) throw new Error(`footprints ${res.status}`);
  return parseFootprints((await res.json()) as Row[]);
}

export function parseFootprints(rows: Row[]): Footprint[] {
  const out: Footprint[] = [];
  for (const r of rows) {
    if (r.feature_code && !BUILDING_CODES.has(r.feature_code)) continue;
    const height = Number(r.height_roof) * FEET;
    if (!Number.isFinite(height) || height < MIN_HEIGHT_M) continue;
    const g = r.the_geom;
    const polys = g?.type === "MultiPolygon" ? (g.coordinates as LngLat[][][]) : g?.type === "Polygon" ? [g.coordinates as LngLat[][]] : [];
    const year = Number(r.construction_year);
    const known = Number.isFinite(year) && year > 1600 && year < 2100 ? year : null;
    const key = r.doitt_id ?? r.bin ?? `${out.length}`;
    polys.forEach((rings, i) => {
      if (!rings[0] || rings[0].length < 4) return;
      const id = polys.length > 1 ? `${key}.${i}` : key;
      const seed = hash01(id);
      out.push({ id, rings, height, year: known, material: materialFor(height, known, seed), seed });
    });
  }
  return out;
}

/**
  The likely facade for a NYC building from its height and age. Prewar walk-ups are
  red brick, with brownstone rows among the oldest; prewar towers are limestone;
  postwar slabs are buff brick; towers from the glass era are curtain walls.
  The seed mixes them the way a real block does.
*/
export function materialFor(height: number, year: number | null, seed: number): Material {
  const { brick, brownstone, limestone, glass, buffBrick } = MATERIAL;
  if (year === null) {
    if (height >= 120) return glass;
    if (height >= 60) return seed < 0.7 ? limestone : glass;
    if (height >= 30) return seed < 0.5 ? brownstone : seed < 0.8 ? brick : limestone;
    if (height >= 15) return seed < 0.7 ? brick : brownstone;
    return brick;
  }
  if (year < 1945) {
    if (height >= 45) return seed < 0.6 ? limestone : brick;
    if (year < 1910 && height <= 18) return seed < 0.45 ? brownstone : brick;
    return seed < 0.8 ? brick : seed < 0.9 ? limestone : brownstone;
  }
  if (height >= 150) return glass;
  if (year >= 1990 && height >= 30) return seed < 0.65 ? glass : buffBrick;
  if (year >= 1958 && height >= 60) return seed < 0.6 ? glass : seed < 0.85 ? buffBrick : limestone;
  return seed < 0.55 ? buffBrick : seed < 0.92 ? brick : limestone;
}

/** FNV-1a of a string, as a number in [0, 1). */
export function hash01(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 4294967296;
}
