import { useEffect, useRef, useState } from "react";
import type { FlyoverProps } from "./FlyoverMapLibre.tsx";

/*
  Google Photorealistic 3D Tiles through the Maps JavaScript API <gmp-map-3d>.
  Used only when VITE_GOOGLE_MAPS_KEY is set (a browser key restricted to our
  domains). flyCameraTo lands on the building, flyCameraAround circles it.
  Any load error calls onFail and the screen switches to MapLibre.
*/
export const GOOGLE_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined;

type LatLngAlt = { lat: number; lng: number; altitude: number };
type Camera = { center: LatLngAlt; range: number; tilt: number; heading: number };
type Map3D = HTMLElement & {
  flyCameraTo(o: { endCamera: Camera; durationMillis: number }): void;
  flyCameraAround(o: { camera: Camera; durationMillis: number; repeatCount?: number }): void;
  stopCameraAnimation?(): void;
};
type Maps3DLib = {
  Map3DElement: new (o: Record<string, unknown>) => Map3D;
  Marker3DElement: new (o: Record<string, unknown>) => HTMLElement;
};
type GoogleNs = { maps: { importLibrary(name: string): Promise<unknown> } };

let loading: Promise<Maps3DLib> | null = null;

function loadMaps3D(key: string): Promise<Maps3DLib> {
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const cb = `__lemonaidMaps${Date.now()}`;
    (window as unknown as Record<string, () => void>)[cb] = () => resolve();
    const s = document.createElement("script");
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&v=beta&loading=async&callback=${cb}`;
    s.async = true;
    s.onerror = () => reject(new Error("maps script failed"));
    document.head.appendChild(s);
  }).then(() => (window as unknown as { google: GoogleNs }).google.maps.importLibrary("maps3d") as Promise<Maps3DLib>);
  loading.catch(() => (loading = null));
  return loading;
}

const START: Camera = { center: { lat: 40.705, lng: -73.975, altitude: 0 }, range: 14000, tilt: 45, heading: -25 };

export function Flyover3D({ target, violations, reducedMotion, onLanded, onFail }: FlyoverProps) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<Map3D | null>(null);
  const lib = useRef<Maps3DLib | null>(null);
  const markers = useRef<HTMLElement[]>([]);
  const [ready, setReady] = useState(false);
  const cbs = useRef({ onLanded, onFail });
  useEffect(() => {
    cbs.current = { onLanded, onFail };
  });

  useEffect(() => {
    if (!GOOGLE_KEY || !box.current) return;
    let alive = true;
    const timeout = setTimeout(() => alive && !map.current && cbs.current.onFail(), 8000);
    loadMaps3D(GOOGLE_KEY)
      .then((l) => {
        if (!alive || !box.current) return;
        lib.current = l;
        const m = new l.Map3DElement({ ...START, mode: "HYBRID", defaultUIHidden: true });
        m.style.width = "100%";
        m.style.height = "100%";
        m.addEventListener("gmp-error", () => cbs.current.onFail());
        box.current.appendChild(m);
        map.current = m;
        setReady(true);
      })
      .catch(() => alive && cbs.current.onFail());
    return () => {
      alive = false;
      clearTimeout(timeout);
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    const m = map.current;
    const l = lib.current;
    if (!m || !l || !target) return;
    for (const mk of markers.current) mk.remove();
    markers.current = [
      new l.Marker3DElement({ position: { lat: target.lat, lng: target.lon, altitude: 60 }, altitudeMode: "RELATIVE_TO_GROUND", extruded: true }),
      ...violations.map((v) => new l.Marker3DElement({ position: { lat: v.lat, lng: v.lon, altitude: 30 }, altitudeMode: "RELATIVE_TO_GROUND", label: String(v.open) })),
    ];
    for (const mk of markers.current) m.appendChild(mk);

    const end: Camera = { center: { lat: target.lat, lng: target.lon, altitude: 20 }, range: 420, tilt: 65, heading: 30 };
    const orbit = () => {
      cbs.current.onLanded();
      if (!reducedMotion) m.flyCameraAround({ camera: end, durationMillis: 24000, repeatCount: 1 });
    };
    if (reducedMotion) {
      Object.assign(m, end);
      orbit();
      return;
    }
    m.addEventListener("gmp-animationend", orbit, { once: true });
    m.flyCameraTo({ endCamera: end, durationMillis: 2600 });
    return () => m.removeEventListener("gmp-animationend", orbit);
  }, [ready, target, violations, reducedMotion]);

  return <div ref={box} className="h-full w-full" />;
}
