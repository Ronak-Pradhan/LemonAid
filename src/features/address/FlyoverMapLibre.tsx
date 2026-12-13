import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MLMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

// Vite pre-bundles maplibre-gl, which breaks its default worker path; point it at the bundled worker.
maplibregl.setWorkerUrl(workerUrl);
import type { Target } from "./types.ts";

/*
  Fallback flyover (no key needed): OpenFreeMap "liberty" style, which carries
  OpenStreetMap building heights as 3D extrusions. Starts over the city, flies to
  the building, lights it in lemon, then circles it until someone touches the map.
*/
const STYLE = "https://tiles.openfreemap.org/styles/liberty";
const NYC = { center: [-73.975, 40.705] as [number, number], zoom: 10.6, pitch: 40, bearing: -25 };

export type FlyoverProps = {
  target: Target | null;
  violations: { lat: number; lon: number; open: number }[];
  reducedMotion: boolean;
  onLanded: () => void;
  onFail: () => void;
};

export function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export function FlyoverMapLibre({ target, violations, reducedMotion, onLanded, onFail }: FlyoverProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const ready = useRef<Promise<void> | null>(null);
  const marker = useRef<maplibregl.Marker | null>(null);
  const cbs = useRef({ onLanded, onFail });
  // Slow drift over the city while nothing is searched; ends on the first search or touch.
  const drift = useRef(!reducedMotion);
  useEffect(() => {
    cbs.current = { onLanded, onFail };
  });

  // Create the map once.
  useEffect(() => {
    if (!box.current) return;
    let m: MLMap;
    try {
      m = new maplibregl.Map({ container: box.current, style: STYLE, ...NYC, attributionControl: { compact: true }, canvasContextAttributes: { antialias: true } });
    } catch {
      cbs.current.onFail();
      return;
    }
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    map.current = m;
    ready.current = new Promise((resolve) => m.once("load", () => resolve()));
    m.on("error", (e) => {
      if (!m.loaded() && String(e.error?.message ?? "").includes("style")) cbs.current.onFail();
    });
    const stopDrift = () => {
      if (!drift.current) return;
      drift.current = false;
      m.stop();
    };
    m.once("mousedown", stopDrift);
    m.once("touchstart", stopDrift);
    m.once("wheel", stopDrift);
    // A quarter turn a minute: keeps the idle map alive (and painted) without pulling the eye.
    const driftOn = () => {
      if (!drift.current) return;
      m.rotateTo(m.getBearing() - 90, { duration: 60_000, easing: (k) => k });
      m.once("moveend", driftOn);
    };
    void ready.current.then(() => {
      m.resize(); // the grid can settle after the map was created (MapLibre tracks later resizes itself)
      driftOn();
      m.addSource("violations", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
      m.addLayer({
        id: "violations",
        type: "circle",
        source: "violations",
        paint: {
          "circle-color": "#b42318",
          "circle-opacity": 0.85,
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": 2,
          "circle-radius": ["interpolate", ["linear"], ["get", "open"], 1, 7, 12, 16],
        },
      });
    });
    return () => {
      m.remove();
      map.current = null;
    };
  }, []);

  // Fly to each new target.
  useEffect(() => {
    const m = map.current;
    if (!m || !target || !ready.current) return;
    let cancelled = false;
    const stopOrbit = () => m.stop();

    drift.current = false;
    void ready.current.then(() => {
      if (cancelled) return;
      marker.current?.remove();
      const pin = document.createElement("div");
      pin.className = "size-5 rounded-full border-[3px] border-ink bg-lemon shadow";
      marker.current = new maplibregl.Marker({ element: pin }).setLngLat([target.lon, target.lat]).addTo(m);

      const end = { center: [target.lon, target.lat] as [number, number], zoom: 17.3, pitch: 62, bearing: 30 };
      const landed = () => {
        if (cancelled) return;
        const height = highlightBuilding(m, target);
        // Tall towers: pull the camera back so it is not inside the building.
        const zoom = height > 150 ? 15.6 : height > 60 ? 16.4 : m.getZoom();
        cbs.current.onLanded();
        if (reducedMotion) {
          m.jumpTo({ zoom });
          return;
        }
        if (zoom !== m.getZoom()) m.easeTo({ zoom, duration: 900 });
        // One slow orbit; any touch or drag stops it.
        m.once("mousedown", stopOrbit);
        m.once("touchstart", stopOrbit);
        m.once("wheel", stopOrbit);
        setTimeout(() => !cancelled && m.rotateTo(m.getBearing() + 300, { duration: 26000, easing: (t) => t }), zoom !== m.getZoom() ? 950 : 0);
      };
      if (reducedMotion) {
        m.jumpTo(end);
        m.once("idle", landed);
      } else {
        m.flyTo({ ...end, duration: 2600, curve: 1.5, essential: false });
        m.once("moveend", () => m.once("idle", landed));
      }
    });
    return () => {
      cancelled = true;
      m.off("mousedown", stopOrbit);
      m.off("touchstart", stopOrbit);
      m.off("wheel", stopOrbit);
    };
  }, [target, reducedMotion]);

  // Nearby buildings with open violations.
  useEffect(() => {
    const m = map.current;
    if (!m || !ready.current) return;
    void ready.current.then(() => {
      (m.getSource("violations") as GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: violations.map((v) => ({ type: "Feature", properties: { open: v.open }, geometry: { type: "Point", coordinates: [v.lon, v.lat] } })),
      });
    });
  }, [violations]);

  return <div ref={box} className="h-full w-full" />;
}

type Ring = [number, number][];

function inRing([x, y]: [number, number], ring: Ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

type Geom = { type: string; coordinates?: unknown };
type Poly = Ring[]; // outer ring, then holes

/** Tiles merge same-height buildings into one MultiPolygon; split it back into single footprints. */
function polygons(g: Geom): Poly[] {
  if (g.type === "Polygon") return [g.coordinates as Poly];
  if (g.type === "MultiPolygon") return g.coordinates as Poly[];
  return [];
}

const centroidDist = (poly: Poly, t: Target) => {
  const r = poly[0] ?? [];
  const c = r.reduce((a, p) => [a[0] + p[0] / r.length, a[1] + p[1] / r.length], [0, 0]);
  return (c[0] - t.lon) ** 2 + (c[1] - t.lat) ** 2;
};

/** Paint the single building footprint that contains the address point lemon (nearest footprint if none does). */
function highlightBuilding(m: MLMap, t: Target): number {
  if (!m.getLayer("building-3d")) return 0;
  const pt = m.project([t.lon, t.lat]);
  const hits = m.queryRenderedFeatures([[pt.x - 60, pt.y - 60], [pt.x + 60, pt.y + 60]], { layers: ["building-3d"] });
  const here: [number, number] = [t.lon, t.lat];
  const parts = hits.flatMap((f) =>
    polygons(f.geometry).map((poly) => ({ poly, height: Number(f.properties.render_height ?? 20), base: Number(f.properties.render_min_height ?? 0) })),
  );
  const best = parts.find((p) => inRing(here, p.poly[0])) ?? [...parts].sort((a, b) => centroidDist(a.poly, t) - centroidDist(b.poly, t))[0];
  if (m.getLayer("target-3d")) m.removeLayer("target-3d");
  if (m.getSource("target-bldg")) m.removeSource("target-bldg");
  if (!best) return 0;
  m.addSource("target-bldg", {
    type: "geojson",
    data: { type: "Feature", properties: { height: best.height + 0.5, base: best.base }, geometry: { type: "Polygon", coordinates: best.poly } },
  });
  m.addLayer({
    id: "target-3d",
    type: "fill-extrusion",
    source: "target-bldg",
    paint: {
      "fill-extrusion-color": "#ffd84d",
      "fill-extrusion-height": ["get", "height"],
      "fill-extrusion-base": ["get", "base"],
      "fill-extrusion-opacity": 1,
    },
  });
  return best.height;
}
