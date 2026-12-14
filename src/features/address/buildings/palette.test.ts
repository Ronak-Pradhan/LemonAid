import { describe, expect, it } from "vitest";
import { STONE_SOFT_STOPS, STONE_STOPS, colorAt, heightColor, rgb } from "./palette.ts";
import { cameraPosition, multiply } from "./TexturedBuildings.ts";

describe("palette", () => {
  it("builds the MapLibre expression from the same stops the shader gets", () => {
    const e = heightColor(STONE_STOPS) as unknown[];
    expect(e.slice(0, 3)).toEqual(["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 10]]);
    expect(e.slice(3)).toEqual(STONE_STOPS.flat());
    expect(STONE_SOFT_STOPS.map(([h]) => h)).toEqual(STONE_STOPS.map(([h]) => h));
  });

  it("interpolates like MapLibre, clamped at the ends", () => {
    expect(colorAt(STONE_STOPS, -5)).toEqual(rgb("#b9654b"));
    expect(colorAt(STONE_STOPS, 999)).toEqual(rgb("#8d959c"));
    const mid = colorAt(STONE_STOPS, 7.5);
    const [a, b] = [rgb("#b9654b"), rgb("#a85a42")];
    mid.forEach((c, i) => expect(c).toBeCloseTo((a[i] + b[i]) / 2, 6));
  });
});

describe("matrices", () => {
  it("multiplies column-major 4x4s", () => {
    const id = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    const t = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 3, 4, 5, 1];
    expect(multiply(id, t)).toEqual(t);
    expect(multiply(t, t).slice(12)).toEqual([6, 8, 10, 1]);
  });

  it("finds the camera of a perspective view", () => {
    // Perspective (fov 90, near 1, far 100) looking down -z from (2, 3, 10).
    const [n, f] = [1, 100];
    const p = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -(f + n) / (f - n), -1, 0, 0, (-2 * f * n) / (f - n), 0];
    const view = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -2, -3, -10, 1];
    const [x, y, z] = cameraPosition(multiply(p, view));
    expect(x).toBeCloseTo(2, 6);
    expect(y).toBeCloseTo(3, 6);
    expect(z).toBeCloseTo(10, 6);
  });
});
