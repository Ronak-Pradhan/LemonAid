import { describe, expect, it } from "vitest";
import { MATERIAL, type Footprint, type LngLat } from "./footprints.ts";
import { GROW_M, STRIDE, buildMesh, cleanRing, insetRings, localFrame, offsetRing, reconcile, targetIds } from "./mesh.ts";

const ORIGIN: LngLat = [-73.97475, 40.6429];
const M = 1 / 111_000; // about one meter of latitude in degrees

/** A w x d meter box (lon/lat) with its south-west corner e, n meters from the origin, clockwise. */
function box(e: number, n: number, w: number, d: number): LngLat[] {
  const k = 1 / (111_320 * Math.cos((ORIGIN[1] * Math.PI) / 180));
  const [x, y] = [ORIGIN[0] + e * k, ORIGIN[1] + n * M];
  return [
    [x, y],
    [x, y + d * M],
    [x + w * k, y + d * M],
    [x + w * k, y],
    [x, y],
  ];
}

const footprint = (id: string, ring: LngLat[], height = 20): Footprint => ({ id, rings: [ring], height, year: 1920, material: MATERIAL.brick, seed: 0.5 });

describe("localFrame", () => {
  it("puts the origin at 0 and measures meters east and north", () => {
    const to = localFrame(ORIGIN);
    expect(to(ORIGIN)[0]).toBeCloseTo(0, 6);
    const [, north] = to([ORIGIN[0], ORIGIN[1] + 100 * M]);
    expect(north).toBeGreaterThan(99);
    expect(north).toBeLessThan(101);
    const [east] = to(box(50, 0, 1, 1)[0]);
    expect(east).toBeCloseTo(50, 0);
  });
});

describe("rings", () => {
  it("drops the closing point and near-duplicates", () => {
    expect(cleanRing([[0, 0], [0.01, 0], [5, 0], [5, 5], [0, 0]])).toEqual([[0, 0], [5, 0], [5, 5]]);
  });

  it("offsets a counter-clockwise square outward by d on every side", () => {
    const out = offsetRing([[0, 0], [10, 0], [10, 10], [0, 10]], 1);
    expect(out[0][0]).toBeCloseTo(-1);
    expect(out[0][1]).toBeCloseTo(-1);
    expect(out[2][0]).toBeCloseTo(11);
    expect(out[2][1]).toBeCloseTo(11);
  });

  it("insets for a parapet, and refuses slivers that would turn inside out", () => {
    const inner = insetRings([[[0, 0], [10, 0], [10, 10], [0, 10]]], 0.5);
    expect(inner?.[0][0][0]).toBeCloseTo(0.5);
    expect(insetRings([[[0, 0], [10, 0], [10, 0.6], [0, 0.6]]], 0.5)).toBeNull();
  });
});

describe("buildMesh", () => {
  const mesh = buildMesh([footprint("a", box(0, 0, 10, 20))], ORIGIN);
  const v = (i: number) => Array.from(mesh.vertices.subarray(i * STRIDE, (i + 1) * STRIDE));

  it("makes walls with outward normals, u along the wall and v up it", () => {
    const walls = Array.from({ length: mesh.vertices.length / STRIDE }, (_, i) => v(i)).filter((x) => x[5] === 0);
    // 4 facade walls + 4 parapet faces, 4 corners each.
    expect(walls).toHaveLength(32);
    const tops = walls.map((x) => x[7]);
    expect(Math.max(...tops)).toBeCloseTo(20 + GROW_M, 5);
    // Facade normals point away from the building's centre (about 5 m east, 10 m north).
    const facade = walls.filter((x) => x[2] === 0);
    for (const x of facade) {
      const out = (x[0] - 5) * x[3] + (x[1] - 10) * x[4];
      expect(out).toBeGreaterThan(0);
    }
    // u runs 0..wall length; the wall length slot holds the length.
    const long = facade.filter((x) => Math.abs(x[8] - (20 + 2 * GROW_M)) < 0.05);
    expect(long.length).toBeGreaterThan(0);
    expect(Math.max(...long.map((x) => x[6]))).toBeCloseTo(long[0][8], 5);
  });

  it("sinks the deck behind a parapet and marks the coping", () => {
    const up = Array.from({ length: mesh.vertices.length / STRIDE }, (_, i) => v(i)).filter((x) => x[5] === 1);
    const coping = up.filter((x) => x[8] === 1);
    const deck = up.filter((x) => x[8] === 0);
    expect(coping.length).toBeGreaterThan(0);
    expect(Math.max(...deck.map((x) => x[2]))).toBeLessThan(Math.min(...coping.map((x) => x[2])));
  });

  it("winds every triangle counter-clockwise from outside", () => {
    for (let t = 0; t < mesh.indices.length; t += 3) {
      const [a, b, c] = [v(mesh.indices[t]), v(mesh.indices[t + 1]), v(mesh.indices[t + 2])];
      const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
      expect(n[0] * a[3] + n[1] * a[4] + n[2] * a[5]).toBeGreaterThan(0);
    }
  });

  it("skips footprints under a square meter", () => {
    expect(buildMesh([footprint("tiny", box(0, 0, 0.6, 0.6))], ORIGIN).indices).toHaveLength(0);
  });
});

describe("targetIds", () => {
  it("finds the building under the address and the ones the map lit", () => {
    const list = [footprint("home", box(0, 0, 10, 10)), footprint("tower", box(10, 0, 10, 10)), footprint("other", box(40, 0, 10, 10))];
    const point = box(5, 5, 0, 0)[0];
    expect([...targetIds(list, point, [])]).toEqual(["home"]);
    expect([...targetIds(list, point, [box(11, 1, 8, 8)])].sort()).toEqual(["home", "tower"]);
  });
});

describe("reconcile", () => {
  const ours = [footprint("a", box(0, 0, 10, 10), 20)];

  it("raises a footprint to the map's slightly taller copy, not to a tower on it", () => {
    expect(reconcile(ours, [{ rings: [box(0, 0, 10, 10)], height: 23, base: 0 }], ORIGIN, 600)[0].height).toBe(23);
    const withTower = reconcile(ours, [{ rings: [box(3, 3, 4, 4)], height: 120, base: 0 }], ORIGIN, 600);
    expect(withTower[0].height).toBe(20);
    // The tower comes back as its own footprint, so it gets a facade too.
    expect(withTower).toHaveLength(2);
    expect(withTower[1].height).toBe(120);
  });

  it("adds map buildings nobody else stands for, once, inside the radius only", () => {
    const shed = { rings: [box(30, 0, 6, 6)], height: 5, base: 0 };
    const out = reconcile(ours, [shed, shed, { rings: [box(900, 0, 6, 6)], height: 9, base: 0 }, { rings: [box(60, 0, 6, 6)], height: 30, base: 12 }], ORIGIN, 600);
    expect(out.map((f) => f.id.startsWith("map:"))).toEqual([false, true]);
  });
});
