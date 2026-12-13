import { useEffect, useRef } from "react";
import * as maplibregl from "maplibre-gl";
import type { GeoJSONSource, Map as MLMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { ExploreBuilding } from "./types.ts";

maplibregl.setWorkerUrl(workerUrl);

const STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
const COLOR = { good: "#1f7a4d", mixed: "#b7791f", bad: "#c53030" };

type Props = {
  center: { lat: number; lon: number };
  buildings: ExploreBuilding[];
  selected: string | null;
  onPick: (lat: number, lon: number) => void;
  onSelect: (bbl: string) => void;
  label: string;
};

function geojson(buildings: ExploreBuilding[], selected: string | null) {
  return {
    type: "FeatureCollection" as const,
    features: buildings.map((b) => ({
      type: "Feature" as const,
      geometry: { type: "Point" as const, coordinates: [b.lon, b.lat] },
      properties: { bbl: b.bbl, color: COLOR[b.kind], sel: b.bbl === selected ? 1 : 0 },
    })),
  };
}

/** A calm street map: tap anywhere to look there; colored dots are the buildings found. */
export function ExploreMap({ center, buildings, selected, onPick, onSelect, label }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MLMap | null>(null);
  const ready = useRef(false);
  const latest = useRef({ buildings, selected, onPick, onSelect });
  useEffect(() => {
    latest.current = { buildings, selected, onPick, onSelect };
  });

  useEffect(() => {
    if (!box.current) return;
    let m: MLMap;
    try {
      m = new maplibregl.Map({ container: box.current, style: STYLE_URL, center: [center.lon, center.lat], zoom: 15.2, attributionControl: { compact: true } });
    } catch {
      return; // no WebGL: the list below still works
    }
    map.current = m;
    m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
    m.on("load", () => {
      m.addSource("b", { type: "geojson", data: geojson(latest.current.buildings, latest.current.selected) });
      m.addLayer({
        id: "b",
        type: "circle",
        source: "b",
        paint: {
          "circle-color": ["get", "color"],
          "circle-radius": ["case", ["==", ["get", "sel"], 1], 11, 7],
          "circle-stroke-color": "#ffffff",
          "circle-stroke-width": ["case", ["==", ["get", "sel"], 1], 3, 2],
        },
      });
      ready.current = true;
    });
    m.on("click", (e) => {
      const hit = ready.current ? m.queryRenderedFeatures(e.point, { layers: ["b"] })[0] : undefined;
      if (hit?.properties?.bbl) latest.current.onSelect(String(hit.properties.bbl));
      else latest.current.onPick(e.lngLat.lat, e.lngLat.lng);
    });
    m.on("mouseenter", "b", () => (m.getCanvas().style.cursor = "pointer"));
    m.on("mouseleave", "b", () => (m.getCanvas().style.cursor = ""));
    return () => {
      ready.current = false;
      m.remove();
      map.current = null;
    };
    // The map is made once; center and data changes are applied below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    map.current?.easeTo({ center: [center.lon, center.lat], zoom: Math.max(map.current.getZoom(), 15), duration: 700 });
  }, [center.lat, center.lon]);

  useEffect(() => {
    if (ready.current) (map.current?.getSource("b") as GeoJSONSource | undefined)?.setData(geojson(buildings, selected));
  }, [buildings, selected]);

  return <div ref={box} role="application" aria-label={label} className="h-[320px] w-full overflow-hidden rounded-[var(--radius-surface)] border border-rule bg-paper sm:h-[440px]" />;
}
