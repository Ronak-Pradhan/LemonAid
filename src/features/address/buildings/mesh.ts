import earcut from "earcut";
import { hash01, materialFor, type Footprint, type LngLat } from "./footprints.ts";

/*
  Footprints to one GPU mesh, in meters around an origin (x east, y north, z up).
  Every wall is its own quad with u = meters along the wall from its start and
  v = meters above the ground, so the shader can lay out window bays that fit
  each wall exactly and floors that start at the street. Roofs are flat caps.
  Each building is grown a little (GROW_M out and up) so it stands just proud of
  the map's own flat extrusion of the same building and hides it (the two sources'
  outlines differ by up to about a meter). The roof is a deck sunk behind a
  parapet with a stone coping, as on a real NYC roof, so every roof has a crisp
  rim from above.
*/
export const GROW_M = 1.2;
const PARAPET_M = 0.9;
const COPING_M = 0.35;
/**
  Floats per vertex: position 3, normal 3, uv 2, wall length 1, height 1, material 1, seed 1.
  On roofs the wall length slot is 1 on the coping and 0 on the deck.
*/
export const STRIDE = 12;

export type Mesh = {
  origin: LngLat;
  vertices: Float32Array;
  indices: Uint32Array;
};

type XY = [number, number];

const EARTH_RADIUS = 6371008.8;
const CIRCUMFERENCE = 2 * Math.PI * EARTH_RADIUS;

/** Web Mercator x, y in 0..1 (MapLibre's world square). */
export function mercator([lon, lat]: LngLat): XY {
  const y = (180 - (180 / Math.PI) * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360))) / 360;
  return [(180 + lon) / 360, y];
}

/** One meter in Mercator units at a latitude (MapLibre's meterInMercatorCoordinateUnits). */
export function meterInMercator(lat: number): number {
  return 1 / CIRCUMFERENCE / Math.cos((lat * Math.PI) / 180);
}

/** lon/lat to local meters around the origin, through Mercator so it lines up with the map exactly. */
export function localFrame(origin: LngLat) {
  const [ox, oy] = mercator(origin);
  const s = meterInMercator(origin[1]);
  return (p: LngLat): XY => {
    const [x, y] = mercator(p);
    return [(x - ox) / s, -(y - oy) / s];
  };
}

const area2 = (r: XY[]) => r.reduce((a, p, i) => {
  const q = r[(i + 1) % r.length];
  return a + p[0] * q[1] - q[0] * p[1];
}, 0);

/** Drops the closing point and near-duplicate points (under 5 cm). */
export function cleanRing(r: XY[]): XY[] {
  const out: XY[] = [];
  for (const p of r) {
    const q = out[out.length - 1];
    if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.05) out.push(p);
  }
  while (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.05) out.pop();
  return out;
}

/**
  Moves every edge `d` meters away from the solid (outer ring counter-clockwise, holes
  clockwise, so the solid is always on the left). Sharp corners are capped at 2d.
*/
export function offsetRing(r: XY[], d: number): XY[] {
  const n = r.length;
  return r.map((p, i) => {
    const a = r[(i - 1 + n) % n];
    const b = r[(i + 1) % n];
    const n0 = rightNormal(a, p);
    const n1 = rightNormal(p, b);
    let bx = n0[0] + n1[0];
    let by = n0[1] + n1[1];
    const len = Math.hypot(bx, by);
    if (len < 1e-9) return [p[0] + n0[0] * d, p[1] + n0[1] * d];
    bx /= len;
    by /= len;
    const k = d / Math.max(0.5, bx * n0[0] + by * n0[1]);
    return [p[0] + bx * k, p[1] + by * k];
  });
}

/**
  Every ring moved `d` into the solid, or null when that would turn a ring inside
  out or shrink it to a sliver (then the roof has no parapet).
*/
export function insetRings(rings: XY[][], d: number): XY[][] | null {
  const out = rings.map((r) => offsetRing(r, -d));
  for (const [i, r] of out.entries()) {
    const before = area2(rings[i]);
    const after = area2(r);
    if (Math.sign(after) !== Math.sign(before)) return null;
    if (i === 0 && Math.abs(after) < Math.abs(before) * 0.3) return null;
  }
  return out;
}

function rightNormal(a: XY, b: XY): XY {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  return [dy / l, -dx / l];
}

export function buildMesh(footprints: Footprint[], origin: LngLat, grow = GROW_M): Mesh {
  const toLocal = localFrame(origin);
  const verts: number[] = [];
  const idx: number[] = [];

  for (const f of footprints) {
    const rings = f.rings
      .map((ring) => cleanRing(ring.map(toLocal)))
      .filter((r) => r.length >= 3)
      .map((r, i) => {
        // Outer ring counter-clockwise, holes clockwise.
        const ccw = area2(r) > 0;
        return (i === 0) === ccw ? r : [...r].reverse();
      });
    if (!rings.length || Math.abs(area2(rings[0])) < 2) continue;
    const grown = rings.map((r) => offsetRing(r, grow));
    const top = f.height + grow;
    const vert = (x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, len: number) => {
      verts.push(x, y, z, nx, ny, nz, u, v, len, top, f.material, f.seed);
      return verts.length / STRIDE - 1;
    };

    // A wall quad from a to b, z0 to z1, counter-clockwise seen from its right-hand side.
    const wall = (a: XY, b: XY, z0: number, z1: number) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.05) return;
      const [nx, ny] = rightNormal(a, b);
      const v0 = vert(a[0], a[1], z0, nx, ny, 0, 0, z0, len);
      const v1 = vert(b[0], b[1], z0, nx, ny, 0, len, z0, len);
      const v2 = vert(b[0], b[1], z1, nx, ny, 0, len, z1, len);
      const v3 = vert(a[0], a[1], z1, nx, ny, 0, 0, z1, len);
      idx.push(v0, v1, v2, v0, v2, v3);
    };

    // Facades: one quad per edge, facing out.
    for (const r of grown) for (let i = 0; i < r.length; i++) wall(r[i], r[(i + 1) % r.length], 0, top);

    // Parapet: the inner faces, facing the deck, then the coping on top. Skipped where an
    // inset outline would fold over itself (slivers, tiny sheds).
    const inner = top > 4 ? insetRings(grown, COPING_M) : null;
    const deckZ = inner ? top - PARAPET_M : top;
    if (inner) {
      for (const r of inner) for (let i = 0; i < r.length; i++) wall(r[(i + 1) % r.length], r[i], deckZ, top);
      for (const [k, r] of grown.entries()) {
        const q = inner[k];
        for (let i = 0; i < r.length; i++) {
          const j = (i + 1) % r.length;
          const o0 = vert(r[i][0], r[i][1], top, 0, 0, 1, r[i][0], r[i][1], 1);
          const o1 = vert(r[j][0], r[j][1], top, 0, 0, 1, r[j][0], r[j][1], 1);
          const i1 = vert(q[j][0], q[j][1], top, 0, 0, 1, q[j][0], q[j][1], 1);
          const i0 = vert(q[i][0], q[i][1], top, 0, 0, 1, q[i][0], q[i][1], 1);
          // The solid is on the left of r, so (o0, o1, i1) runs counter-clockwise from above.
          idx.push(o0, o1, i1, o0, i1, i0);
        }
      }
    }

    // Deck: earcut over the outline and holes, every triangle turned to face up.
    const flat: number[] = [];
    const holes: number[] = [];
    for (const [i, r] of (inner ?? grown).entries()) {
      if (i > 0) holes.push(flat.length / 2);
      for (const p of r) flat.push(p[0], p[1]);
    }
    const base = verts.length / STRIDE;
    for (let i = 0; i < flat.length; i += 2) vert(flat[i], flat[i + 1], deckZ, 0, 0, 1, flat[i], flat[i + 1], 0);
    const tris = earcut(flat, holes);
    for (let i = 0; i < tris.length; i += 3) {
      const [a, b, c] = [tris[i], tris[i + 1], tris[i + 2]];
      const up = (flat[2 * b] - flat[2 * a]) * (flat[2 * c + 1] - flat[2 * a + 1]) - (flat[2 * b + 1] - flat[2 * a + 1]) * (flat[2 * c] - flat[2 * a]) > 0;
      idx.push(base + a, base + (up ? b : c), base + (up ? c : b));
    }
  }

  return { origin, vertices: new Float32Array(verts), indices: new Uint32Array(idx) };
}

/* ---------- which footprints are the searched building ---------- */

export function inRing([x, y]: LngLat, ring: LngLat[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const ringCentroid = (r: LngLat[]): LngLat => r.reduce<LngLat>((c, p) => [c[0] + p[0] / r.length, c[1] + p[1] / r.length], [0, 0]);

/**
  Footprints that are the searched building: the one under the address point and any
  that overlap the map's lit footprint. They are drawn in lemon too, which also fills
  in towers whose map outline is only a sliver of the building.
*/
export function targetIds(footprints: Footprint[], point: LngLat, lit: LngLat[][]): Set<string> {
  const ids = new Set<string>();
  const litCenters = lit.map(ringCentroid);
  for (const b of footprints) {
    const outer = b.rings[0];
    const c = ringCentroid(outer);
    const hit =
      inRing(point, outer) ||
      litCenters.some((lc) => inRing(lc, outer)) ||
      lit.some((ring) => inRing(c, ring));
    if (hit) ids.add(b.id);
  }
  return ids;
}

/* ---------- the map's own buildings ---------- */

/** One polygon of the map's own extrusions: its outline, roof height and base height (m). */
export type MapBuilding = { rings: LngLat[][]; height: number; base: number };

type Box = [x0: number, y0: number, x1: number, y1: number];
const CELL_DEG = 0.0005;

function bbox(ring: LngLat[]): Box {
  const b: Box = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of ring) {
    b[0] = Math.min(b[0], x);
    b[1] = Math.min(b[1], y);
    b[2] = Math.max(b[2], x);
    b[3] = Math.max(b[3], y);
  }
  return b;
}

/** Items bucketed by the ~50 m cells their bounding box touches. */
class Grid<T> {
  private cells = new Map<string, T[]>();
  add(box: Box, item: T) {
    this.each(box, (k) => {
      const list = this.cells.get(k);
      if (list) list.push(item);
      else this.cells.set(k, [item]);
    });
  }
  /** Items whose box may contain the point. */
  at([x, y]: LngLat): T[] {
    return this.cells.get(`${Math.floor(x / CELL_DEG)}:${Math.floor(y / CELL_DEG)}`) ?? [];
  }
  /** Items whose box may overlap the box (may repeat). */
  near(box: Box): T[] {
    const out: T[] = [];
    this.each(box, (k) => out.push(...(this.cells.get(k) ?? [])));
    return out;
  }
  private each([x0, y0, x1, y1]: Box, fn: (key: string) => void) {
    for (let x = Math.floor(x0 / CELL_DEG); x <= Math.floor(x1 / CELL_DEG); x++) {
      for (let y = Math.floor(y0 / CELL_DEG); y <= Math.floor(y1 / CELL_DEG); y++) fn(`${x}:${y}`);
    }
  }
}

/** The two sources round heights differently; a much taller map part is a tower on a podium. */
const sameBuilding = (ours: number, theirs: number) => theirs <= ours * 1.35 + 6;

/**
  Lines the footprints up with the map's own flat extrusions, which stay drawn
  underneath, so no flat wall or roof shows through:
  - each footprint is raised to the height of the map's building for it (the one
    covering its centre, or whose centre it covers), when that is only a little taller;
  - map buildings within `radius` m of `origin` that no footprint stands for (new
    towers the city's data has at an old height, towers on podiums, odd sheds) are
    added as footprints of their own, so they get facades too.
*/
export function reconcile(footprints: Footprint[], map: MapBuilding[], origin: LngLat, radius: number): Footprint[] {
  if (!map.length) return footprints;
  const mapGrid = new Grid<MapBuilding & { c: LngLat }>();
  for (const b of map) {
    if (b.rings[0]?.length) mapGrid.add(bbox(b.rings[0]), { ...b, c: ringCentroid(b.rings[0]) });
  }
  const ours = new Grid<Footprint>();
  const raised = footprints.map((f) => {
    const outer = f.rings[0];
    const c = ringCentroid(outer);
    let height = f.height;
    for (const b of mapGrid.at(c)) {
      if (b.height > height && sameBuilding(f.height, b.height) && inRing(c, b.rings[0])) height = b.height;
    }
    for (const b of mapGrid.near(bbox(outer))) {
      if (b.height > height && sameBuilding(f.height, b.height) && inRing(b.c, outer)) height = b.height;
    }
    const g = height === f.height ? f : { ...f, height };
    ours.add(bbox(outer), g);
    return g;
  });

  const toLocal = localFrame(origin);
  const seen = new Set<string>();
  const extra: Footprint[] = [];
  for (const b of map) {
    const outer = b.rings[0];
    // Parts that start in the air (skybridges, upper setbacks) would grow a wall down to the street.
    if (!outer?.length || b.height < 2.5 || b.base > 0) continue;
    const c = ringCentroid(outer);
    const [x, y] = toLocal(c);
    if (Math.hypot(x, y) > radius) continue;
    const under = ours.at(c).filter((f) => inRing(c, f.rings[0]));
    if (under.some((f) => sameBuilding(f.height, b.height))) continue;
    // The same building comes once per map tile it was loaded in.
    const key = `${Math.round(c[0] * 1e5)}:${Math.round(c[1] * 1e5)}:${Math.round(b.height)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const id = `map:${key}`;
    const seed = hash01(id);
    extra.push({ id, rings: b.rings, height: b.height, year: null, material: materialFor(b.height, null, seed), seed });
  }
  return [...raised, ...extra];
}
