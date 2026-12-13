import { ExternalLink } from "lucide-react";
import { useT9 } from "./strings.ts";

/*
  2D location map. LemonAid 1 used Leaflet; an OpenStreetMap embed gives the same
  marker with no new dependency. The 3D view belongs to Check an address (T7).
*/
export function BuildingMap({ lat, lon }: { lat: number; lon: number }) {
  const t9 = useT9();
  const bbox = [lon - 0.0045, lat - 0.0025, lon + 0.0045, lat + 0.0025].map((v) => v.toFixed(6)).join(",");
  const embed = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat.toFixed(6)},${lon.toFixed(6)}`;
  const open = `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=18/${lat.toFixed(6)}/${lon.toFixed(6)}`;
  return (
    <figure className="space-y-1">
      <iframe
        title={t9("b.map")}
        src={embed}
        loading="lazy"
        className="block h-56 w-full rounded-[var(--radius-surface)] border border-rule bg-rule/40 sm:h-64"
      />
      <figcaption className="flex justify-end text-sm">
        <a href={open} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold underline underline-offset-4">
          {t9("b.map.open")} <ExternalLink aria-hidden className="size-4" />
        </a>
      </figcaption>
    </figure>
  );
}
