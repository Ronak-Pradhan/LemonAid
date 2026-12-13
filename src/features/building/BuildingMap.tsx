export default function BuildingMap({ lat, lon, address }: { lat: number; lon: number; address: string }) {
  const url = new URL("https://www.openstreetmap.org/export/embed.html");
  url.searchParams.set("bbox", [lon-.005, lat-.003, lon+.005, lat+.003].join(","));
  url.searchParams.set("marker", [lat,lon].join(","));
  return <iframe title={address} src={url.href} loading="lazy" className="h-56 w-full rounded-lg" />;
}
