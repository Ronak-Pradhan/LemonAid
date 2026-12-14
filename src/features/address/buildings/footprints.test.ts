import { describe, expect, it } from "vitest";
import { MATERIAL, hash01, materialFor, parseFootprints } from "./footprints.ts";

const square = (x: number, y: number, d = 0.0001) => [
  [
    [x, y],
    [x + d, y],
    [x + d, y + d],
    [x, y + d],
    [x, y],
  ],
];

describe("parseFootprints", () => {
  it("reads polygons, feet to meters, year and a stable seed", () => {
    const [f] = parseFootprints([
      { the_geom: { type: "MultiPolygon", coordinates: [square(-73.97, 40.64)] }, doitt_id: "7", height_roof: "60", construction_year: "1915", feature_code: "2100" },
    ]);
    expect(f.id).toBe("7");
    expect(f.height).toBeCloseTo(18.288, 3);
    expect(f.year).toBe(1915);
    expect(f.rings[0]).toHaveLength(5);
    expect(f.seed).toBe(hash01("7"));
  });

  it("skips non-buildings, sheds and missing heights; splits multipolygons", () => {
    const rows = [
      { the_geom: { type: "MultiPolygon", coordinates: [square(0, 0)] }, doitt_id: "bridge", height_roof: "80", feature_code: "2110" },
      { the_geom: { type: "MultiPolygon", coordinates: [square(0, 0)] }, doitt_id: "shed", height_roof: "6" },
      { the_geom: { type: "MultiPolygon", coordinates: [square(0, 0)] }, doitt_id: "nothing" },
      { the_geom: { type: "MultiPolygon", coordinates: [square(0, 0), square(1, 1)] }, doitt_id: "two", height_roof: "40", construction_year: "0" },
    ];
    const out = parseFootprints(rows);
    expect(out.map((f) => f.id)).toEqual(["two.0", "two.1"]);
    expect(out[0].year).toBeNull();
  });
});

describe("materialFor", () => {
  it("dresses buildings by age and height, NYC style", () => {
    expect(materialFor(16, 1925, 0.1)).toBe(MATERIAL.brick);
    expect(materialFor(14, 1899, 0.2)).toBe(MATERIAL.brownstone);
    expect(materialFor(80, 1930, 0.3)).toBe(MATERIAL.limestone);
    expect(materialFor(200, 2005, 0.9)).toBe(MATERIAL.glass);
    expect(materialFor(40, 1965, 0.2)).toBe(MATERIAL.buffBrick);
    // Unknown year: by height, like the flat palette.
    expect(materialFor(8, null, 0.9)).toBe(MATERIAL.brick);
    expect(materialFor(140, null, 0.1)).toBe(MATERIAL.glass);
  });

  it("never returns the lemon of the searched building", () => {
    for (let h = 3; h < 400; h += 7) {
      for (const y of [null, 1890, 1930, 1960, 1995, 2020]) expect(materialFor(h, y, (h % 10) / 10)).not.toBe(MATERIAL.lemon);
    }
  });
});

describe("hash01", () => {
  it("is stable and in [0, 1)", () => {
    expect(hash01("abc")).toBe(hash01("abc"));
    expect(hash01("abc")).not.toBe(hash01("abd"));
    for (const s of ["", "1", "123456", "map:1:2:3"]) {
      expect(hash01(s)).toBeGreaterThanOrEqual(0);
      expect(hash01(s)).toBeLessThan(1);
    }
  });
});
