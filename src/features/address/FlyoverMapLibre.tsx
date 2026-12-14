import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { ExpressionSpecification, GeoJSONSource, LayerSpecification, Map as MLMap, StyleSpecification } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { MapPin } from "lucide-react";
import { useT } from "../../lib/i18n.tsx";
import { GROW_M, type MapBuilding } from "./buildings/mesh.ts";
import { STONE_SOFT_STOPS, STONE_STOPS, heightColor } from "./buildings/palette.ts";
import { TexturedBuildings } from "./buildings/TexturedBuildings.ts";
import type { Target } from "./types.ts";

// Vite pre-bundles maplibre-gl, which breaks its default worker path; point it at the bundled worker.
maplibregl.setWorkerUrl(workerUrl);

/*
  Fallback flyover (no key needed): OpenFreeMap "liberty" style, which carries
  OpenStreetMap building heights as 3D extrusions, recoloured in the app's warm
  paper and stone. The flight starts over the city the moment the address is
  geocoded, curves in, lands on the building, lights it in lemon with an ink
  footprint and a pulsing ring at its base, drops the violation dots in, then circles slowly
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
/** How far the lemon building stands out of the map's and the facades' copies of it (m). */
const LEMON_PROUD_M = GROW_M + 0.5;
const DROP_MS = 520;

/**
  The city in the iteration 3 palette: warm paper ground, sand blocks, soft stone
  buildings, muted sage parks and a grey-green river, quiet warm-grey labels. The
  searched building is the one lemon thing on the map; violation dots are brick.
*/
const TINT = {
  ground: "#f1ebdf",
  block: "rgba(228, 218, 200, 0.5)",
  park: "#dfe2cc",
  parkEdge: "#cdd2b4",
  water: "#c6d3d0",
  waterLabel: "#5b6f6b",
  road: "#fbf8f2",
  casing: "#e2d8c6",
  casingMajor: "#cfc1a9",
  rail: "#c7bba6",
  building: "#e3d9c7",
  buildingEdge: "#d3c6af",
  boundary: "#b9ac95",
  label: "#4f4a40",
  labelSoft: "#7b7365",
  halo: "rgba(250, 247, 239, 0.94)",
};
/**
  Building colour by height, NYC style (red brick, brownstone, limestone, grey glass),
  and the same washed towards paper once the building is lit. Around the address the
  buildings also get real facades (buildings/TexturedBuildings.ts).
*/
const STONE = heightColor(STONE_STOPS);
const STONE_SOFT = heightColor(STONE_SOFT_STOPS);
/** The searched building: lemon walls, ink outline at the base. */
const TARGET = { fill: "#ffd84d", deep: "#e8b80f", ink: "#14213d" };
const OTHERS_OPACITY = 0.95;
const OTHERS_DIMMED = 0.86;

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

type Anim = { pulse: number; drop: number; glide: number };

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
  const anim = useRef<Anim>({ pulse: 0, drop: 0, glide: 0 });
  const facades = useRef<TexturedBuildings | null>(null);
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
        m = new maplibregl.Map({
          container: el,
          style,
          ...NYC,
          // Lets the camera aim at a tower's middle (no terrain, so the ground stays at 0 m).
          centerClampedToGround: false,
          attributionControl: { compact: true },
          canvasContextAttributes: { antialias: true },
        });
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
        facades.current = addOverlayLayers(mm);
        driftOn();
        resolveReady(mm);
      });
    })();

    return () => {
      dead = true;
      cancelAnimationFrame(a.pulse);
      cancelAnimationFrame(a.drop);
      cancelAnimationFrame(a.glide);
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
    const a = anim.current;
    const stopOrbit = () => {
      cancelAnimationFrame(a.glide);
      m?.stop();
    };
    drift.current = false;
    landed.current = false;

    void ready.current.then(async (mm) => {
      if (cancelled) return;
      m = mm;
      // The neighbourhood's footprints load while the camera flies; the facades fade in on landing.
      facades.current?.load(target.lat, target.lon);
      cancelAnimationFrame(a.drop);
      cancelAnimationFrame(a.glide);
      // The flight starts from ground level again (a tower view aims above it; flyTo keeps that height).
      if (mm.getCenterElevation()) mm.jumpTo({ elevation: 0 });
      mm.removeFeatureState({ source: "violations" });
      dimOthers(mm, false);
      clearBuilding(mm);
      setTargetPoint(mm, [target.lon, target.lat], 16);
      startPulse(mm, a, reducedMotion);

      const end = { ...END, center: [target.lon, target.lat] as [number, number] };
      const land = () => {
        if (cancelled) return;
        const hit = highlightBuilding(mm, target);
        if (hit) setTargetPoint(mm, hit.center, hit.radius);
        dimOthers(mm, true);
        facades.current?.land([target.lon, target.lat], hit?.rings ?? [], mapBuildings(mm), reducedMotion);
        landed.current = true;
        startDrop(mm, a, dots.current, reducedMotion);
        // Tall towers: pull the camera back and aim at the tower's middle, not its base, so the
        // whole lemon shaft stays in frame and the orbit turns around it.
        const height = hit?.height ?? 0;
        const frame = height > 60 ? { zoom: height > 150 ? 15.8 : 16.5, pitch: 56, elevation: Math.min(height * 0.4, 140) } : null;
        cbs.current.onLanded();
        if (reducedMotion) {
          if (frame) mm.jumpTo(frame);
          return;
        }
        if (frame) glide(mm, a, frame, 900);
        // One slow orbit; any touch or drag stops it.
        mm.once("mousedown", stopOrbit);
        mm.once("touchstart", stopOrbit);
        mm.once("wheel", stopOrbit);
        setTimeout(() => !cancelled && mm.rotateTo(mm.getBearing() + 300, { duration: 26000, easing: (k) => k }), frame ? 950 : 0);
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
        // Right after a jump the old view's tiles still count as loaded; the new ones are only
        // requested on the next frame, so settle from there.
        mm.once("render", settle);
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
        <MapPin aria-hidden className="size-5 text-brick motion-safe:animate-pulse" />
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
    let layout = l.layout as Record<string, unknown> | undefined;
    switch (l.type) {
      case "background":
        paint["background-color"] = TINT.ground;
        break;
      case "fill":
        if (id === "water") paint["fill-color"] = TINT.water;
        else if (/park|grass|wood|wetland/.test(id)) {
          paint["fill-color"] = TINT.park;
          paint["fill-outline-color"] = TINT.parkEdge;
        } else if (id === "building") {
          paint["fill-color"] = TINT.building;
          paint["fill-outline-color"] = TINT.buildingEdge;
        } else paint["fill-color"] = TINT.block;
        break;
      case "line":
        if (/water/.test(id)) paint["line-color"] = TINT.water;
        else if (/rail/.test(id)) paint["line-color"] = TINT.rail;
        else if (/boundary/.test(id)) paint["line-color"] = TINT.boundary;
        else if (/park/.test(id)) paint["line-color"] = TINT.parkEdge;
        else if (/casing/.test(id)) paint["line-color"] = /motorway|trunk|primary|secondary|link/.test(id) ? TINT.casingMajor : TINT.casing;
        else paint["line-color"] = TINT.road;
        break;
      case "fill-extrusion":
        paint["fill-extrusion-color"] = STONE;
        paint["fill-extrusion-vertical-gradient"] = true;
        paint["fill-extrusion-opacity"] = OTHERS_OPACITY;
        paint["fill-extrusion-opacity-transition"] = { duration: 900, delay: 0 };
        paint["fill-extrusion-color-transition"] = { duration: 900, delay: 0 };
        break;
      case "symbol":
        paint["text-color"] = /water/.test(id) ? TINT.waterLabel : /highway|label_other/.test(id) ? TINT.labelSoft : TINT.label;
        paint["text-halo-color"] = TINT.halo;
        paint["text-halo-width"] = 1.4;
        // Neighbourhood names in sentence case: no all-caps labels anywhere in the app.
        if (layout?.["text-transform"] === "uppercase") layout = { ...layout, "text-transform": "none" };
        break;
    }
    return [{ ...l, paint, ...(layout ? { layout } : {}) } as AnyLayer];
  });
  // Warm late-afternoon light from the south-west: sunlit faces read as pale stone, the
  // sides in shade a few steps darker, so every block shows its form.
  return { ...style, layers, light: { anchor: "viewport", color: "#fff8ec", intensity: 0.42, position: [1.25, 215, 42] } };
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

function addOverlayLayers(m: MLMap): TexturedBuildings | null {
  const lemon = token("--color-lemon", TARGET.fill);
  const deep = token("--color-lemon-deep", TARGET.deep);
  const ink = token("--color-ink", TARGET.ink);
  const brick = token("--color-brick", "#a8432c");
  m.addSource("target-pt", { type: "geojson", data: EMPTY });
  m.addSource("target-bldg", { type: "geojson", data: EMPTY });
  m.addSource("violations", { type: "geojson", data: EMPTY });
  const flat = { "circle-pitch-alignment": "map", "circle-pitch-scale": "map" } as const;
  // Ground marks go under the city's extrusions, so nearby walls hide them instead of being washed over.
  const under = m.getLayer("building-3d") ? "building-3d" : undefined;
  const ground = (layer: Parameters<MLMap["addLayer"]>[0]) => m.addLayer(layer, under);
  // Sunlight pooled on the ground around the building, then a dark ink footprint with a soft ink
  // shadow, so the lemon walls stand on a crisp edge wherever their base is in view.
  ground({ id: "target-glow", type: "circle", source: "target-pt", paint: { ...flat, "circle-color": lemon, "circle-opacity": 0.55, "circle-blur": 1, "circle-radius": 0 } });
  ground({ id: "target-outline-glow", type: "line", source: "target-bldg", paint: { "line-color": ink, "line-width": 16, "line-blur": 12, "line-opacity": 0.32 } });
  ground({ id: "target-outline", type: "line", source: "target-bldg", paint: { "line-color": ink, "line-width": 3, "line-opacity": 0.95 } });
  // Each pulse ring is a lemon band with a thin ink edge, so it reads on the light ground.
  for (const id of ["target-ring-a", "target-ring-b"]) {
    ground({
      id: `${id}-edge`,
      type: "circle",
      source: "target-pt",
      paint: { ...flat, "circle-opacity": 0, "circle-stroke-color": ink, "circle-stroke-width": 6, "circle-stroke-opacity": 0, "circle-radius": 0 },
    });
    ground({
      id,
      type: "circle",
      source: "target-pt",
      paint: { ...flat, "circle-opacity": 0, "circle-stroke-color": deep, "circle-stroke-width": 3.5, "circle-stroke-opacity": 0, "circle-radius": 0 },
    });
  }
  m.addLayer({
    id: "target-3d",
    type: "fill-extrusion",
    source: "target-bldg",
    paint: {
      "fill-extrusion-color": lemon,
      "fill-extrusion-height": ["get", "height"],
      "fill-extrusion-base": ["get", "base"],
      "fill-extrusion-vertical-gradient": true,
      "fill-extrusion-opacity": 1,
    },
  });
  const p: ExpressionSpecification = ["coalesce", ["feature-state", "p"], 0];
  const size: ExpressionSpecification = ["interpolate", ["linear"], ["get", "open"], ...DOT_STOPS.flat()];
  // Under the lit building, so a cluster of dots never hides it.
  m.addLayer({
    id: "violations",
    type: "circle",
    source: "violations",
    paint: {
      // Same size near and far, so dot size only ever means the violation count.
      "circle-pitch-scale": "viewport",
      "circle-color": brick,
      // Pops in with a small overshoot: p * (1 + 0.35 sin(pi p)).
      "circle-radius": ["*", size, p, ["+", 1, ["*", 0.35, ["sin", ["*", ["pi"], p]]]]],
      "circle-opacity": ["*", 0.92, ["min", 1, ["*", 2, p]]],
      "circle-stroke-color": "#fffdf8",
      "circle-stroke-width": 2,
      "circle-stroke-opacity": ["min", 1, ["*", 2, p]],
    },
  }, "target-3d");
  // Facades cover the city's flat extrusions, and go over the street labels too, so a street
  // behind a building hides its name instead of printing it across the walls.
  if (!m.getLayer("building-3d")) return null;
  const facades = new TexturedBuildings(lemon);
  m.addLayer(facades, "violations");
  return facades;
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

type Frame = { zoom: number; pitch: number; elevation: number };

/**
  Eases zoom, pitch and center elevation together. MapLibre's own easeTo leaves the
  elevation alone without terrain, so this steps the camera with jumpTo each frame.
*/
function glide(m: MLMap, a: Anim, to: Frame, ms: number) {
  cancelAnimationFrame(a.glide);
  const from: Frame = { zoom: m.getZoom(), pitch: m.getPitch(), elevation: m.getCenterElevation() };
  const t0 = performance.now();
  const frame = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    const e = 1 - (1 - k) ** 3;
    const lerp = (key: keyof Frame) => from[key] + (to[key] - from[key]) * e;
    m.jumpTo({ zoom: lerp("zoom"), pitch: lerp("pitch"), elevation: lerp("elevation") });
    if (k < 1) a.glide = requestAnimationFrame(frame);
  };
  a.glide = requestAnimationFrame(frame);
}

/** Two rings that swell out from the building's base and fade, half a beat apart. Static under reduced motion. */
function startPulse(m: MLMap, a: Anim, reducedMotion: boolean) {
  cancelAnimationFrame(a.pulse);
  const ring = (id: string, phase: number) => {
    const s = pointState.get(m);
    if (!s) return;
    const e = 1 - (1 - phase) ** 3;
    m.setPaintProperty(id, "circle-radius", groundRadius(s.radius * (1 + 0.85 * e), s.center[1], 7 * (1 + e)), { validate: false });
    m.setPaintProperty(id, "circle-stroke-opacity", (1 - phase) ** 1.4, { validate: false });
    m.setPaintProperty(`${id}-edge`, "circle-radius", groundRadius(s.radius * (1 + 0.85 * e), s.center[1], 7 * (1 + e)), { validate: false });
    m.setPaintProperty(`${id}-edge`, "circle-stroke-opacity", 0.45 * (1 - phase) ** 1.4, { validate: false });
  };
  if (reducedMotion) {
    ring("target-ring-a", 0.3);
    m.setPaintProperty("target-ring-b", "circle-stroke-opacity", 0);
    m.setPaintProperty("target-ring-b-edge", "circle-stroke-opacity", 0);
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

/** Meters between two lon/lat points (flat approximation, fine at building scale). */
function meters([x1, y1]: [number, number], [x2, y2]: [number, number]) {
  const k = (Math.PI / 180) * 6371008.8;
  return Math.hypot((x2 - x1) * k * Math.cos((y1 * Math.PI) / 180), (y2 - y1) * k);
}

/** Distance from a point to a segment, in meters (projected on the segment in degree space). */
function toSegment(p: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = dx * dx + dy * dy;
  const k = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len)) : 0;
  return meters(p, [a[0] + k * dx, a[1] + k * dy]);
}

/** True when two footprints share a wall: some corner of one lies within 3 m of an edge of the other. */
function touches(a: Ring, b: Ring) {
  const near = (pts: Ring, ring: Ring) => pts.some((p) => ring.some((q, i) => i > 0 && toSegment(p, ring[i - 1], q) < 3));
  return near(a, b) || near(b, a);
}

/** The map's own extruded buildings in the loaded tiles, one entry per polygon. */
function mapBuildings(m: MLMap): MapBuilding[] {
  const src = m.getLayer("building-3d");
  if (!src?.source || !src.sourceLayer) return [];
  const filter = m.getFilter("building-3d") ?? undefined;
  return m.querySourceFeatures(src.source, { sourceLayer: src.sourceLayer, filter }).flatMap((f) =>
    polygons(f.geometry).map((rings) => ({ rings, height: Number(f.properties.render_height ?? 0), base: Number(f.properties.render_min_height ?? 0) })),
  );
}

function dimOthers(m: MLMap, dimmed: boolean) {
  if (!m.getLayer("building-3d")) return;
  m.setPaintProperty("building-3d", "fill-extrusion-opacity", dimmed ? OTHERS_DIMMED : OTHERS_OPACITY);
  m.setPaintProperty("building-3d", "fill-extrusion-color", dimmed ? STONE_SOFT : STONE);
}

function clearBuilding(m: MLMap) {
  (m.getSource("target-bldg") as GeoJSONSource | undefined)?.setData(EMPTY);
}

/** Light the single footprint that contains the address point (nearest footprint if none does). */
function highlightBuilding(m: MLMap, t: Target): { height: number; center: [number, number]; radius: number; rings: [number, number][][] } | null {
  if (!m.getLayer("building-3d")) return null;
  const pt = m.project([t.lon, t.lat]);
  const hits = m.queryRenderedFeatures([[pt.x - 60, pt.y - 60], [pt.x + 60, pt.y + 60]], { layers: ["building-3d"] });
  const here: [number, number] = [t.lon, t.lat];
  const parts = hits.flatMap((f) =>
    polygons(f.geometry).map((poly) => ({ poly, height: Number(f.properties.render_height ?? 20), base: Number(f.properties.render_min_height ?? 0) })),
  );
  const near = (poly: Poly) => dist2({ lon: centroid(poly)[0], lat: centroid(poly)[1] }, t);
  const found = parts.find((p) => inRing(here, p.poly[0])) ?? [...parts].sort((a, b) => near(a.poly) - near(b.poly))[0];
  if (!found) return null;
  // An address point often lands on a low podium or a sliver between a complex's towers
  // (1 Eagle Street). Then the tallest tower that shares a wall with it is the building.
  const tower = found.height < 25 ? parts.filter((p) => p.height > 60 && touches(p.poly[0], found.poly[0])).sort((a, b) => b.height - a.height)[0] : undefined;
  const best = tower ?? found;
  const center = centroid(best.poly);
  const radius = radiusMeters(best.poly, center);
  // Towers are often mapped as several touching parts of one height: light them all, or the
  // unlit part's wall stands in front of the lemon one.
  const pieces = best.height > 60 ? [best, ...parts.filter((p) => p.poly !== best.poly && Math.abs(p.height - best.height) < 1 && touches(p.poly[0], best.poly[0]))] : [best];
  // The lit copy stands a little proud of the city's own extrusion and of the textured copy
  // around it (LEMON_PROUD_M out and up), so their walls never share a plane and flicker.
  const proud = pieces.map(({ poly }) => {
    const c = centroid(poly);
    const grow = 1 + LEMON_PROUD_M / radiusMeters(poly, c);
    return poly.map((ring) => ring.map(([x, y]) => [c[0] + (x - c[0]) * grow, c[1] + (y - c[1]) * grow]));
  });
  (m.getSource("target-bldg") as GeoJSONSource | undefined)?.setData({
    type: "Feature",
    properties: { height: best.height + LEMON_PROUD_M, base: best.base },
    geometry: { type: "MultiPolygon", coordinates: proud },
  });
  return { height: best.height, center, radius, rings: pieces.map(({ poly }) => poly[0]) };
}
