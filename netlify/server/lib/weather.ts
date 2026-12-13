// Outside temperature for the heat rule (F3): a heat or hot water fix only closes
// as "not disputed" after at least one night at or below 55F in NYC.
// Source: Open-Meteo hourly temperatures for Central Park (free, no key).
// MOCK_WEATHER=1, or any network failure, uses fixtures/weather/nyc-hourly.json.
import { fixture, isMock } from "./mock.ts";

export const COLD_NIGHT_F = 55;
const NY = "America/New_York";
const CENTRAL_PARK = { latitude: "40.7829", longitude: "-73.9654" };
const TIMEOUT_MS = 5000;
const DAY_MS = 24 * 3600 * 1000;
const CACHE_MS = 15 * 60 * 1000;

/** Open-Meteo hourly block with timeformat=unixtime (seconds). */
export type Hourly = { time: number[]; temperature_2m: (number | null)[] };

export type WeatherOptions = { now?: Date; fetchImpl?: typeof fetch };

const hourFmt = new Intl.DateTimeFormat("en-US", { timeZone: NY, hour: "numeric", hourCycle: "h23" });
const dateFmt = new Intl.DateTimeFormat("en-CA", { timeZone: NY, year: "numeric", month: "2-digit", day: "2-digit" });

/** 10 PM up to (not including) 6 AM, New York time: the heat law's night hours. */
export function isNightHour(ms: number): boolean {
  const hour = Number(hourFmt.format(new Date(ms)));
  return hour >= 22 || hour < 6;
}

/** True if any night reading after `sinceMs` and not after `nowMs` was at or below 55F. */
export function hadColdNight(hourly: Hourly, sinceMs: number, nowMs: number): boolean {
  return hourly.time.some((sec, i) => {
    const ms = sec * 1000;
    const temp = hourly.temperature_2m[i];
    return ms > sinceMs && ms <= nowMs && temp !== null && temp <= COLD_NIGHT_F && isNightHour(ms);
  });
}

/**
 * The fixture's days shifted onto the dates being checked, so a mocked heat fix
 * sees a warm first night and a cold second night whenever it happens.
 */
function fixtureHourly(sinceMs: number): Hourly {
  const { hourly } = fixture<{ hourly: Hourly }>("weather/nyc-hourly.json");
  const days = Math.floor((sinceMs - hourly.time[0] * 1000) / DAY_MS);
  const shift = (days * DAY_MS) / 1000;
  return { time: hourly.time.map((t) => t + shift), temperature_2m: hourly.temperature_2m };
}

async function fetchHourly(sinceMs: number, nowMs: number, fetchImpl: typeof fetch): Promise<Hourly> {
  // The forecast API keeps about 3 months of past hours; repairs are recent.
  const start = Math.max(sinceMs, nowMs - 90 * DAY_MS);
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    ...CENTRAL_PARK,
    hourly: "temperature_2m",
    temperature_unit: "fahrenheit",
    timezone: NY,
    timeformat: "unixtime",
    start_date: dateFmt.format(new Date(start)),
    end_date: dateFmt.format(new Date(nowMs)),
  }).toString();
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!res.ok) throw new Error(`Open-Meteo answered ${res.status}`);
  const body = (await res.json()) as { hourly?: Hourly };
  const h = body.hourly;
  if (!h || !Array.isArray(h.time) || !Array.isArray(h.temperature_2m) || h.time.length !== h.temperature_2m.length) {
    throw new Error("Open-Meteo sent no hourly temperatures");
  }
  return h;
}

// A cold night that happened stays true; "not yet" is rechecked after 15 minutes.
const cache = new Map<string, { value: boolean; at: number }>();

/** Test helper: forget cached answers. */
export function resetWeatherCache(): void {
  cache.clear();
}

/** True if NYC had a night reading at or below 55F after `isoDate`. Never throws. */
export async function coldNightSince(isoDate: string, opts: WeatherOptions = {}): Promise<boolean> {
  const nowMs = (opts.now ?? new Date()).getTime();
  const sinceMs = Date.parse(isoDate);
  if (!Number.isFinite(sinceMs) || sinceMs >= nowMs) return false;

  const hit = cache.get(isoDate);
  if (hit && (hit.value || nowMs - hit.at < CACHE_MS)) return hit.value;

  let value: boolean;
  if (isMock("weather")) {
    value = hadColdNight(fixtureHourly(sinceMs), sinceMs, nowMs);
  } else {
    try {
      value = hadColdNight(await fetchHourly(sinceMs, nowMs, opts.fetchImpl ?? fetch), sinceMs, nowMs);
    } catch (err) {
      console.warn(`coldNightSince: weather unavailable (${(err as Error).message}); using the demo fixture.`);
      return hadColdNight(fixtureHourly(sinceMs), sinceMs, nowMs); // not cached: retry the real source next time
    }
  }
  cache.set(isoDate, { value, at: nowMs });
  return value;
}
