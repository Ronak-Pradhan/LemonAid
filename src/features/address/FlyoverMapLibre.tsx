import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, Map as MLMap, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { MapPin } from "lucide-react";
import { useT } from "../../lib/i18n.tsx";
import type { Target } from "./types.ts";

// Vite pre-bundles maplibre-gl, which breaks its default worker path; point it at the bundled worker.
maplibregl.setWorkerUrl(workerUrl);

/*
  Fallback flyover (no key needed): OpenFreeMap "liberty" style, which carries
  OpenStreetMap building heights as 3D extrusions, recoloured in the app's cool
  blue and white. The flight starts over the city the moment the address is
  geocoded, curves in, lands on the building, lights it in brand blue with a
  pulsing ring at its base, drops the violation dots in, then circles slowly
  until someone touches the map. Reduced motion: no flight, orbit or pulse; it
  jumps to the final view. A paper placeholder covers the box until the first
  tiles have painted, so a cold load never shows an empty panel.
*/
const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const NYC = { center: [-73.975, 40.705] as [number, number], zoom: 10.6, pitch: 40, bearing: -25 };
const END = { zoom: 17.3, pitch: 62, bearing: 30 };
const FLIGHT_MS = 4200;
/** Longest the flight waits for the overview tiles, so the viewer sees where it starts. */
const FIRST_PAINT_WAIT_MS = 2500;
/** Longest the landing waits for the building tiles; it lands without the lit footprint after that. */
const LAND_WAIT_MS = 6000;
const PULSE_MS = 2600;
const DROP_MS = 520;

/** The city in the palette: cool blue-greys derived from the DESIGN.md tokens (paper, rule, ink). */
const TINT = {
  ground: "#edf1f6",
  block: "rgba(213, 221, 232, 0.55)",
  park: "#dbe5e4",
  water: "#bccfeb",
  road: "#ffffff",
  casing: "#d2d9e4",
  casingMajor: "#b9c4d6",
  rail: "#b3bece",
  building: "#d3dcea",
  boundary: "#a9b4c6",
  label: "#3d4a63",
  labelSoft: "#5b6880",
  labelWater: "#45608e",
  halo: "rgba(255, 255, 255, 0.92)",
};
const OTHERS_OPACITY = 0.9;
const OTHERS_DIMMED = 0.74;

/** A design token from tokens.css, with the brief's value as fallback (MapLibre needs literal colours). */
function token(name: string, fallback: string) {
  if (typeof document === "undefined") return fallback;
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
}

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

type Anim = { pulse: number; drop: number };

export function FlyoverMapLibre({ target, violations, reducedMotion, onLanded, onFail }: FlyoverProps) {
  const t = useT();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const ready = useRef<Promise<MLMap> | null>(null);
  const firstPaint = useRef<Promise<void> | null>(null);
  const [painted, setPainted] = useState(false);
  const cbs = useRef({ onLanded, onFail });
  const reduced = useRef(reducedMotion);
  // Slow drift over the city while nothing is searched; ends on the first search or touch.
  const drift = useRef(!reducedMotion);
  const anim = useRef<Anim>({ pulse: 0, drop: 0 });
  const landed = useRef(false);
  const dots = useRef(0);
  const targetRef = useRef(target);
  useEffect(() => {
    cbs.current = { onLanded, onFail };
    reduced.current = reducedMotion;
    targetRef.current = target;
  });

  // Create the map once, from the tinted style.
  useEffect(() => {
    if (!box.current) return;
    const el = box.current;
    let m: MLMap | null = null;
    let dead = false;
    let resolveReady: (m: MLMap) => void = () => {};
    let resolvePaint: () => void = () => {};
    ready.current = new Promise((r) => (resolveReady = r));
    firstPaint.current = new Promise((r) => (resolvePaint = r));
    const a = anim.current;

    void (async () => {
      let style: StyleSpecification;
      try {
        const res = await fetch(STYLE_URL);
        if (!res.ok) throw new Error(String(res.status));
        style = tintStyle((await res.json()) as StyleSpecification);
      } catch {
        if (!dead) cbs.current.onFail();
        return;
      }
      if (dead) return;
      try {
        m = new maplibregl.Map({ container: el, style, ...NYC, attributionControl: { compact: true }, canvasContextAttributes: { antialias: true } });
      } catch {
        cbs.current.onFail();
        return;
      }
      const mm = m;
      mm.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
      map.current = mm;
      // Icons the style names but its sprite lacks: an empty image instead of a console warning per icon.
      mm.on("styleimagemissing", (e) => {
        if (!mm.hasImage(e.id)) mm.addImage(e.id, { width: 1, height: 1, data: new Uint8Array(4) });
      });
      mm.on("error", (e) => {
        if (!mm.loaded() && String(e.error?.message ?? "").includes("style")) cbs.current.onFail();
      });
      // The first frame with every visible tile drawn lifts the placeholder.
      const onRender = () => {
        if (!mm.isStyleLoaded() || !mm.areTilesLoaded()) return;
        mm.off("render", onRender);
        setPainted(true);
        resolvePaint();
      };
      mm.on("render", onRender);

      const stopDrift = () => {
        if (!drift.current) return;
        drift.current = false;
        mm.stop();
      };
      mm.once("mousedown", stopDrift);
      mm.once("touchstart", stopDrift);
      mm.once("wheel", stopDrift);
      // A quarter turn a minute: keeps the idle map alive without pulling the eye.
      const driftOn = () => {
        if (!drift.current) return;
        mm.rotateTo(mm.getBearing() - 90, { duration: 60_000, easing: (k) => k });
        mm.once("moveend", driftOn);
      };
      mm.once("load", () => {
        mm.resize(); // the grid can settle after the map was created (MapLibre tracks later resizes itself)
        // On phones the open credits wrap over the map; fold them behind the (i) button.
        if (el.clientWidth < 640) el.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show");
        addOverlayLayers(mm);
        driftOn();
        resolveReady(mm);
      });
    })();

    return () => {
      dead = true;
      cancelAnimationFrame(a.pulse);
      cancelAnimationFrame(a.drop);
      m?.remove();
      map.current = null;
    };
  }, []);

  // Fly to each new target the moment it is known (geocoding is faster than the report).
  useEffect(() => {
    if (!target || !ready.current) return;
    let cancelled = false;
    let m: MLMap | null = null;
    let stopWaiting = () => {};
    const stopOrbit = () => m?.stop();
    drift.current = false;
    landed.current = false;
    const a = anim.current;

    void ready.current.then(async (mm) => {
      if (cancelled) return;
      m = mm;
      cancelAnimationFrame(a.drop);
      mm.removeFeatureState({ source: "violations" });
      dimOthers(mm, OTHERS_OPACITY);
      clearBuilding(mm);
      setTargetPoint(mm, [target.lon, target.lat], 16);
      startPulse(mm, a, reducedMotion);

      const end = { ...END, center: [target.lon, target.lat] as [number, number] };
      const land = () => {
        if (cancelled) return;
        const hit = highlightBuilding(mm, target);
        if (hit) setTargetPoint(mm, hit.center, hit.radius);
        dimOthers(mm, OTHERS_DIMMED);
        landed.current = true;
        startDrop(mm, a, dots.current, reducedMotion);
        // Tall towers: pull the camera back so it is not inside the building.
        const height = hit?.height ?? 0;
        const zoom = height > 150 ? 15.6 : height > 60 ? 16.4 : mm.getZoom();
        cbs.current.onLanded();
        if (reducedMotion) {
          mm.jumpTo({ zoom });
          return;
        }
        const pull = zoom !== mm.getZoom();
        if (pull) mm.easeTo({ zoom, duration: 900 });
        // One slow orbit; any touch or drag stops it.
        mm.once("mousedown", stopOrbit);
        mm.once("touchstart", stopOrbit);
        mm.once("wheel", stopOrbit);
        setTimeout(() => !cancelled && mm.rotateTo(mm.getBearing() + 300, { duration: 26000, easing: (k) => k }), pull ? 950 : 0);
      };
      // Land as soon as the building tiles are drawn (queryRenderedFeatures needs them). Not on
      // "idle": the pulse repaints every frame, so the map is never idle while it runs.
      const settle = () => {
        if (cancelled) return;
        if (mm.areTilesLoaded()) return land();
        const onRender = () => mm.areTilesLoaded() && done();
        const timer = setTimeout(() => done(), LAND_WAIT_MS);
        const done = () => {
          stopWaiting();
          land();
        };
        stopWaiting = () => {
          mm.off("render", onRender);
          clearTimeout(timer);
        };
        mm.on("render", onRender);
      };

      if (reducedMotion) {
        mm.jumpTo(end);
        settle();
        return;
      }
      await Promise.race([firstPaint.current, new Promise((r) => setTimeout(r, FIRST_PAINT_WAIT_MS))]);
      if (cancelled) return;
      mm.flyTo({ ...end, duration: FLIGHT_MS, curve: 1.42, essential: true });
      mm.once("moveend", settle);
    });
    return () => {
      cancelled = true;
      stopWaiting();
      m?.off("mousedown", stopOrbit);
      m?.off("touchstart", stopOrbit);
      m?.off("wheel", stopOrbit);
    };
  }, [target, reducedMotion]);

  // Nearby buildings with open violations: nearest first, so they ripple outward when they drop in.
  useEffect(() => {
    if (!ready.current) return;
    const a = anim.current;
    let cancelled = false;
    void ready.current.then((mm) => {
      if (cancelled) return;
      const here = targetRef.current;
      const sorted = [...violations].sort((p, q) => (here ? dist2(p, here) - dist2(q, here) : 0));
      cancelAnimationFrame(a.drop);
      mm.removeFeatureState({ source: "violations" });
      (mm.getSource("violations") as GeoJSONSource | undefined)?.setData({
        type: "FeatureCollection",
        features: sorted.map((v, i) => ({ type: "Feature", id: i + 1, properties: { open: v.open }, geometry: { type: "Point", coordinates: [v.lon, v.lat] } })),
      });
      dots.current = sorted.length;
      if (landed.current) startDrop(mm, a, sorted.length, reduced.current);
    });
    return () => {
      cancelled = true;
    };
  }, [violations]);

  return (
    <div className="relative h-full w-full">
      <div ref={box} className="h-full w-full" />
      <MapPlaceholder show={!painted} label={t("addr.map.loading")} />
    </div>
  );
}

/** Paper stand-in with a faint street grid while the first tiles load. */
function MapPlaceholder({ show, label }: { show: boolean; label: string }) {
  return (
    <div
      aria-hidden={!show}
      className={`pointer-events-none absolute inset-0 grid place-items-center overflow-hidden bg-paper transition-opacity duration-500 ${show ? "opacity-100" : "opacity-0"}`}
    >
      <svg aria-hidden className="absolute inset-0 size-full text-rule" preserveAspectRatio="xMidYMid slice" viewBox="0 0 400 300">
        <defs>
          <pattern id="map-grid" width="34" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(-29)">
            <path d="M0 0H34M0 0V22" fill="none" stroke="currentColor" strokeWidth="1" />
          </pattern>
          <radialGradient id="map-fade">
            <stop offset="0" stopColor="#fff" stopOpacity="0.9" />
            <stop offset="1" stopColor="#fff" stopOpacity="0.15" />
          </radialGradient>
          <mask id="map-mask">
            <rect width="400" height="300" fill="url(#map-fade)" />
          </mask>
        </defs>
        <rect width="400" height="300" fill="url(#map-grid)" mask="url(#map-mask)" />
        <path d="M-20 228 C 90 170, 210 205, 420 92" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" opacity="0.55" />
      </svg>
      <p role="status" className="relative inline-flex items-center gap-2 rounded-[var(--radius-pill)] bg-sheet/90 px-4 py-2 font-semibold text-ink-2 shadow-card">
        <MapPin aria-hidden className="size-5 text-info motion-safe:animate-pulse" />
        {label}
      </p>
    </div>
  );
}

/* ---------- style ---------- */

type AnyLayer = LayerSpecification & { paint?: Record<string, unknown> };

/** Recolour the liberty style in the app palette and drop the noise (POI icons, shields, shaded relief). */
export function tintStyle(style: StyleSpecification): StyleSpecification {
  const layers = (style.layers as AnyLayer[]).flatMap((l): AnyLayer[] => {
    const id = l.id;
    if (l.type === "raster") return [];
    if (l.type === "symbol" && /^poi|shield|one_way/.test(id)) return [];
    if (id === "road_area_pattern") return [];
    const paint: Record<string, unknown> = { ...(l.paint ?? {}) };
    switch (l.type) {
      case "background":
        paint["background-color"] = TINT.ground;
        break;
      case "fill":
        if (id === "water") paint["fill-color"] = TINT.water;
        else if (/park|grass|wood|wetland/.test(id)) paint["fill-color"] = TINT.park;
        else if (id === "building") {
          paint["fill-color"] = TINT.building;
          paint["fill-outline-color"] = TINT.casing;
        } else paint["fill-color"] = TINT.block;
        break;
      case "line":
        if (/water/.test(id)) paint["line-color"] = TINT.water;
        else if (/rail/.test(id)) paint["line-color"] = TINT.rail;
        else if (/boundary/.test(id)) paint["line-color"] = TINT.boundary;
        else if (/park/.test(id)) paint["line-color"] = TINT.park;
        else if (/casing/.test(id)) paint["line-color"] = /motorway|trunk|primary|secondary|link/.test(id) ? TINT.casingMajor : TINT.casing;
        else paint["line-color"] = TINT.road;
        break;
      case "fill-extrusion":
        paint["fill-extrusion-color"] = TINT.building;
        paint["fill-extrusion-opacity"] = OTHERS_OPACITY;
        paint["fill-extrusion-opacity-transition"] = { duration: 900, delay: 0 };
        break;
      case "symbol":
        paint["text-color"] = /water/.test(id) ? TINT.labelWater : /highway|label_other/.test(id) ? TINT.labelSoft : TINT.label;
        paint["text-halo-color"] = TINT.halo;
        break;
    }
    return [{ ...l, paint } as AnyLayer];
  });
  // Softer, cooler light: walls read as pale blue-grey instead of dark grey.
  return { ...style, layers, light: { anchor: "viewport", color: "#f4f7ff", intensity: 0.3, position: [1.2, 200, 35] } };
}

/* ---------- overlay layers ---------- */

const EMPTY = { type: "FeatureCollection" as const, features: [] };

/** Open-violation count to dot radius (px): small for 1, clearly bigger by 15. The legend mirrors these stops. */
export const DOT_STOPS: [open: number, px: number][] = [
  [1, 4.5],
  [5, 7],
  [15, 10.5],
  [40, 14],
];

function addOverlayLayers(m: MLMap) {
  const info = token("--color-info", "#1d4ed8");
  const alert = token("--color-alert", "#b42318");
  m.addSource("target-pt", { type: "geojson", data: EMPTY });
  m.addSource("target-bldg", { type: "geojson", data: EMPTY });
  m.addSource("violations", { type: "geojson", data: EMPTY });
  const flat = { "circle-pitch-alignment": "map", "circle-pitch-scale": "map" } as const;
  m.addLayer({ id: "target-glow", type: "circle", source: "target-pt", paint: { ...flat, "circle-color": info, "circle-opacity": 0.2, "circle-blur": 1, "circle-radius": 0 } });
  m.addLayer({ id: "target-outline-glow", type: "line", source: "target-bldg", paint: { "line-color": info, "line-width": 14, "line-blur": 10, "line-opacity": 0.35 } });
  m.addLayer({ id: "target-outline", type: "line", source: "target-bldg", paint: { "line-color": info, "line-width": 2.5, "line-opacity": 0.9 } });
  for (const id of ["target-ring-a", "target-ring-b"]) {
    m.addLayer({
      id,
      type: "circle",
      source: "target-pt",
      paint: { ...flat, "circle-opacity": 0, "circle-stroke-color": info, "circle-stroke-width": 2.5, "circle-stroke-opacity": 0, "circle-radius": 0 },
    });
  }
  m.addLayer({
    id: "target-3d",
    type: "fill-extrusion",
    source: "target-bldg",
    paint: {
      "fill-extrusion-color": info,
      "fill-extrusion-height": ["get", "height"],
      "fill-extrusion-base": ["get", "base"],
      "fill-extrusion-opacity": 1,
    },
  });
  const p: ExpressionSpecification = ["coalesce", ["feature-state", "p"], 0];
  const size: ExpressionSpecification = ["interpolate", ["linear"], ["get", "open"], ...DOT_STOPS.flat()];
  m.addLayer({
    id: "violations",
    type: "circle",
    source: "violations",
    paint: {
      // Same size near and far, so dot size only ever means the violation count.
      "circle-pitch-scale": "viewport",
      "circle-color": alert,
      // Pops in with a small overshoot: p * (1 + 0.35 sin(pi p)).
      "circle-radius": ["*", size, p, ["+", 1, ["*", 0.35, ["sin", ["*", ["pi"], p]]]]],
      "circle-opacity": ["*", 0.88, ["min", 1, ["*", 2, p]]],
      "circle-stroke-color": "#ffffff",
      "circle-stroke-width": 2,
      "circle-stroke-opacity": ["min", 1, ["*", 2, p]],
    },
  });
}

const EARTH = 40075016.686;

/** A circle radius that stays `meters` wide on the ground at every zoom, never under `minPx`. */
function groundRadius(meters: number, lat: number, minPx: number): ExpressionSpecification {
  const px0 = (meters * 512) / (EARTH * Math.cos((lat * Math.PI) / 180));
  const stops = [8, 11, 13, 15, 17, 19, 22].flatMap((z) => [z, Math.max(minPx, px0 * 2 ** z)]);
  return ["interpolate", ["exponential", 2], ["zoom"], ...stops];
}

type PointState = { center: [number, number]; radius: number };
const pointState = new WeakMap<MLMap, PointState>();

function setTargetPoint(m: MLMap, center: [number, number], radius: number) {
  pointState.set(m, { center, radius });
  (m.getSource("target-pt") as GeoJSONSource | undefined)?.setData({ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: center } });
  m.setPaintProperty("target-glow", "circle-radius", groundRadius(radius * 1.7, center[1], 10));
}

/** Two rings that swell out from the building's base and fade, half a beat apart. Static under reduced motion. */
function startPulse(m: MLMap, a: Anim, reducedMotion: boolean) {
  cancelAnimationFrame(a.pulse);
  const ring = (id: string, phase: number) => {
    const s = pointState.get(m);
    if (!s) return;
    const e = 1 - (1 - phase) ** 3;
    m.setPaintProperty(id, "circle-radius", groundRadius(s.radius * (1 + 0.85 * e), s.center[1], 7 * (1 + e)), { validate: false });
    m.setPaintProperty(id, "circle-stroke-opacity", 0.85 * (1 - phase) ** 1.4, { validate: false });
  };
  if (reducedMotion) {
    ring("target-ring-a", 0.3);
    m.setPaintProperty("target-ring-b", "circle-stroke-opacity", 0);
    return;
  }
  const t0 = performance.now();
  const frame = (now: number) => {
    const k = ((now - t0) % PULSE_MS) / PULSE_MS;
    ring("target-ring-a", k);
    ring("target-ring-b", (k + 0.5) % 1);
    a.pulse = requestAnimationFrame(frame);
  };
  a.pulse = requestAnimationFrame(frame);
}

/** Violation dots pop in one after another, nearest first; all at once under reduced motion. */
function startDrop(m: MLMap, a: Anim, n: number, reducedMotion: boolean) {
  cancelAnimationFrame(a.drop);
  if (!n) return;
  // Feature ids are 1-based (an id of 0 is easy to lose as falsy).
  const set = (i: number, p: number) => m.setFeatureState({ source: "violations", id: i + 1 }, { p });
  if (reducedMotion) {
    for (let i = 0; i < n; i++) set(i, 1);
    return;
  }
  const step = Math.min(90, 1100 / n);
  const t0 = performance.now();
  const frame = (now: number) => {
    let done = true;
    for (let i = 0; i < n; i++) {
      const p = Math.min(1, Math.max(0, (now - t0 - i * step) / DROP_MS));
      if (p < 1) done = false;
      set(i, p);
    }
    if (!done) a.drop = requestAnimationFrame(frame);
  };
  a.drop = requestAnimationFrame(frame);
}

const dist2 = (p: { lat: number; lon: number }, t: Target) => (p.lon - t.lon) ** 2 + (p.lat - t.lat) ** 2;

/* ---------- the searched building ---------- */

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

const centroid = (poly: Poly): [number, number] => {
  const r = poly[0] ?? [];
  return r.reduce<[number, number]>((c, p) => [c[0] + p[0] / r.length, c[1] + p[1] / r.length], [0, 0]);
};

/** Footprint radius in meters: farthest corner from the centroid, kept in a sensible range for the ring. */
function radiusMeters(poly: Poly, c: [number, number]) {
  const k = (Math.PI / 180) * 6371008.8;
  const far = (poly[0] ?? []).reduce((mx, [x, y]) => Math.max(mx, Math.hypot((x - c[0]) * k * Math.cos((c[1] * Math.PI) / 180), (y - c[1]) * k)), 0);
  return Math.min(70, Math.max(10, far));
}

function dimOthers(m: MLMap, opacity: number) {
  if (m.getLayer("building-3d")) m.setPaintProperty("building-3d", "fill-extrusion-opacity", opacity);
}

function clearBuilding(m: MLMap) {
  (m.getSource("target-bldg") as GeoJSONSource | undefined)?.setData(EMPTY);
}

/** Light the single footprint that contains the address point (nearest footprint if none does). */
function highlightBuilding(m: MLMap, t: Target): { height: number; center: [number, number]; radius: number } | null {
  if (!m.getLayer("building-3d")) return null;
  const pt = m.project([t.lon, t.lat]);
  const hits = m.queryRenderedFeatures([[pt.x - 60, pt.y - 60], [pt.x + 60, pt.y + 60]], { layers: ["building-3d"] });
  const here: [number, number] = [t.lon, t.lat];
  const parts = hits.flatMap((f) =>
    polygons(f.geometry).map((poly) => ({ poly, height: Number(f.properties.render_height ?? 20), base: Number(f.properties.render_min_height ?? 0) })),
  );
  const near = (poly: Poly) => dist2({ lon: centroid(poly)[0], lat: centroid(poly)[1] }, t);
  const best = parts.find((p) => inRing(here, p.poly[0])) ?? [...parts].sort((a, b) => near(a.poly) - near(b.poly))[0];
  if (!best) return null;
  const center = centroid(best.poly);
  const radius = radiusMeters(best.poly, center);
  // The lit copy stands a little proud of the city's own extrusion (about 0.6 m out, 0.5 m up),
  // so their walls never share a plane and flicker against each other.
  const grow = 1 + 0.6 / radius;
  const proud = best.poly.map((ring) => ring.map(([x, y]) => [center[0] + (x - center[0]) * grow, center[1] + (y - center[1]) * grow]));
  (m.getSource("target-bldg") as GeoJSONSource | undefined)?.setData({
    type: "Feature",
    properties: { height: best.height + 0.5, base: best.base },
    geometry: { type: "Polygon", coordinates: proud },
  });
  return { height: best.height, center, radius };
}
