import { useState } from "react";
import { useLang } from "../../lib/i18n.tsx";
import { FlyoverMapLibre, hasWebGL } from "../address/FlyoverMapLibre.tsx";
import { useReducedMotion } from "../address/useReducedMotion.ts";

const noop = () => {};

/** The building in 3D, lit in lemon (same MapLibre flyover as /address). Flat OpenStreetMap without WebGL. */
export default function BuildingMap({ lat, lon, address }: { lat: number; lon: number; address: string }) {
  const { t } = useLang();
  const reduced = useReducedMotion();
  const [flat, setFlat] = useState(() => !hasWebGL());
  const [target] = useState(() => ({ lat, lon, label: address }));
  if (flat) {
    const url = new URL("https://www.openstreetmap.org/export/embed.html");
    url.searchParams.set("bbox", [lon - 0.004, lat - 0.0025, lon + 0.004, lat + 0.0025].join(","));
    url.searchParams.set("marker", [lat, lon].join(","));
    return <iframe title={t("bld.mapTitle")} src={url.href} className="h-72 w-full rounded-[var(--radius-surface)] border border-rule" />;
  }
  return (
    <div aria-label={t("bld.mapTitle")} className="h-72 overflow-hidden rounded-[var(--radius-surface)] border border-rule bg-paper lg:h-80">
      <FlyoverMapLibre target={target} violations={[]} reducedMotion={reduced} onLanded={noop} onFail={() => setFlat(true)} />
    </div>
  );
}
