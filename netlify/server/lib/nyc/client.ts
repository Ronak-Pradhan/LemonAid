const OPEN_DATA = "https://data.cityofnewyork.us/resource";
const timeoutMs = 8_000;

export async function nycJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { signal: AbortSignal.timeout(timeoutMs), headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error(`NYC Open Data returned ${response.status}`);
  return response.json() as Promise<T>;
}

export function datasetUrl(dataset: string, params: Record<string, string>): string {
  const url = new URL(`${OPEN_DATA}/${dataset}.json`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url.toString();
}
