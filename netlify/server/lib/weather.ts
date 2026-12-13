import { fixture } from "./mock.ts";

type HourlyWeather = { hourly: { time: number[]; temperature_2m: (number | null)[] } };

const nycHour = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York", hour: "numeric", hourCycle: "h23",
});
const DAY = 86_400_000;

function hasColdNight(data: HourlyWeather, start: number, end: number) {
  const { time, temperature_2m } = data.hourly;
  return time.some((stamp, index) => {
    const ms = stamp * 1000;
    const temp = temperature_2m[index];
    if (!Number.isFinite(ms) || ms < start || ms > end || typeof temp !== "number" || !Number.isFinite(temp) || temp > 55) return false;
    const hour = Number(nycHour.format(ms));
    return hour >= 22 || hour < 6;
  });
}

async function queryWeather(endpoint: string, start: number, end: number, fetcher: typeof fetch) {
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    latitude: "40.7128", longitude: "-74.006", hourly: "temperature_2m",
    temperature_unit: "fahrenheit", timeformat: "unixtime", timezone: "GMT",
    start_date: new Date(start).toISOString().slice(0, 10),
    end_date: new Date(end).toISOString().slice(0, 10),
  }).toString();
  const response = await fetcher(url, { signal: AbortSignal.timeout(8_000) });
  if (!response.ok) throw new Error(`Weather service returned ${response.status}.`);
  return hasColdNight(await response.json() as HourlyWeather, start, end);
}

export async function coldNightSince(isoDate: string, fetcher: typeof fetch = fetch): Promise<boolean> {
  const start = Date.parse(isoDate);
  if (!Number.isFinite(start)) throw new Error("A valid start date is required.");
  const end = Date.now();
  if (start > end) return false;
  if (process.env.MOCK_WEATHER !== "0") {
    return hasColdNight(fixture<HourlyWeather>("weather/hourly.json"), start, end);
  }
  // Try recent readings first. The archive covers older repairs after its publication lag.
  const recent = Math.max(start, Math.floor(end / DAY) * DAY - 7 * DAY);
  if (await queryWeather("https://api.open-meteo.com/v1/forecast", recent, end, fetcher)) return true;
  return start < recent && queryWeather("https://archive-api.open-meteo.com/v1/archive", start, recent - 1, fetcher);
}
