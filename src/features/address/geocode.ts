import type { Target } from "./types.ts";

/*
  NYC Planning Labs GeoSearch (public, no key): turns the typed address into the
  building's point and BBL so the camera can start flying before the report is ready.
*/
const GEOSEARCH = "https://geosearch.planninglabs.nyc/v2/search";

type Feature = {
  geometry: { coordinates: [number, number] };
  properties: { label: string; borough?: string; addendum?: { pad?: { bbl?: string; bin?: string } } };
};

export async function geocode(q: string, signal?: AbortSignal): Promise<Target | null> {
  const res = await fetch(`${GEOSEARCH}?size=1&text=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) return null;
  const data = (await res.json()) as { features?: Feature[] };
  const f = data.features?.[0];
  if (!f) return null;
  const [lon, lat] = f.geometry.coordinates;
  return {
    lat,
    lon,
    label: f.properties.label.replace(/, USA$/, ""),
    bbl: f.properties.addendum?.pad?.bbl,
    bin: f.properties.addendum?.pad?.bin,
    borough: f.properties.borough,
  };
}

/** A pasted listing link is not an address; T12 resolves it server-side. */
export const looksLikeUrl = (q: string) => /^https?:\/\//i.test(q.trim());
