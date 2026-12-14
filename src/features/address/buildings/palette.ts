import type { ExpressionSpecification } from "maplibre-gl";

/*
  The map's building colours by height, NYC style (PR #75): low walk-ups in red
  brick, mid-rise in brownstone, prewar towers in limestone, the tallest in grey
  glass and steel. One table feeds both the flat MapLibre extrusions (the whole
  city) and the textured buildings around the searched address, so the two meet
  without a seam.
*/
export type Stop = [height: number, hex: string];

/** Flat colour by height (meters). */
export const STONE_STOPS: Stop[] = [
  [0, "#b9654b"],
  [15, "#a85a42"],
  [30, "#946048"],
  [60, "#b9a993"],
  [120, "#9ea4a8"],
  [250, "#8d959c"],
];

/** The same palette washed towards paper: the neighbours step back once the building is lit. */
export const STONE_SOFT_STOPS: Stop[] = [
  [0, "#d4a593"],
  [15, "#c99d8b"],
  [30, "#bfa08f"],
  [60, "#d3c8b9"],
  [120, "#c3c7ca"],
  [250, "#b8bdc2"],
];

/** Warm paper ground under the city; translucent buildings blend towards it. */
export const GROUND = "#f1ebdf";

/** A MapLibre colour-by-height expression from a stop table. */
export function heightColor(stops: Stop[]): ExpressionSpecification {
  return ["interpolate", ["linear"], ["coalesce", ["get", "render_height"], 10], ...stops.flat()] as ExpressionSpecification;
}

/** "#rrggbb" to 0..1 channels. */
export function rgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/** The colour MapLibre's linear interpolate gives at `height` (clamped to the end stops). */
export function colorAt(stops: Stop[], height: number): [number, number, number] {
  if (height <= stops[0][0]) return rgb(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    const [h1, c1] = stops[i];
    if (height <= h1) {
      const [h0, c0] = stops[i - 1];
      const k = (height - h0) / (h1 - h0);
      const a = rgb(c0);
      const b = rgb(c1);
      return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
    }
  }
  return rgb(stops[stops.length - 1][1]);
}
