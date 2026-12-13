import { afterEach, expect, it, vi } from "vitest";
import { coldNightSince, resetWeatherCache, hadColdNight } from "./weather.ts";

afterEach(() => {
  resetWeatherCache();
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

it.each([
  ["2026-12-13T02:00:00Z", 50, false], // 9 PM in New York
  ["2026-12-13T03:00:00Z", 55, true],
  ["2026-12-13T05:00:00Z", 55, true], // midnight
  ["2026-12-13T06:00:00Z", 55.1, false],
  ["2026-12-13T06:00:00Z", null, false],
  ["2026-12-12T04:00:00Z", 40, false], // before repair
  ["2026-12-14T04:00:00Z", 40, false], // future forecast
  ["2026-12-13T11:00:00Z", 50, false], // 6 AM
] as const)("checks NYC night, repair time and observed temperature (%s, %s)", async (iso, temp, expected) => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));
  vi.stubEnv("MOCK_WEATHER", "0");
  const fetcher = vi.fn().mockResolvedValue(Response.json({
    hourly: { time: [Date.parse(iso) / 1000], temperature_2m: [temp] },
  }));
  expect(await coldNightSince("2026-12-12T10:00:00Z", { fetchImpl: fetcher })).toBe(expected);
  expect(new URL(fetcher.mock.calls[0][0]).searchParams.get("timeformat")).toBe("unixtime");
});

it("uses the NYC fixture offline without calling the network", async () => {
  vi.stubEnv("MOCK_WEATHER", "1");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-15T00:00:00Z"));

  const fetcher = vi.fn();

  expect(await coldNightSince(
    "2026-12-12T02:30:00Z",
    { fetchImpl: fetcher }
  )).toBe(true);

  expect(fetcher).not.toHaveBeenCalled();
});

it("ignores cold readings before the repair", () => {
  const hourly = {
    time: [Date.parse("2026-12-12T04:00:00Z") / 1000],
    temperature_2m: [40],
  };

  expect(hadColdNight(
    hourly,
    Date.parse("2026-12-12T10:00:00Z"),
    Date.parse("2026-12-13T12:00:00Z")
  )).toBe(false);
});

it("checks summer nights using New York daylight saving time", async () => {
  vi.stubEnv("MOCK_WEATHER", "0");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-07-20T12:00:00Z"));

  const fetcher = vi.fn().mockResolvedValue(Response.json({
    hourly: {
      time: [Date.parse("2026-07-02T02:00:00Z") / 1000],
      temperature_2m: [55],
    },
  }));

  expect(await coldNightSince(
    "2026-07-01T00:00:00Z",
    { fetchImpl: fetcher }
  )).toBe(true);

  expect(fetcher).toHaveBeenCalledTimes(1);

  const url = new URL(fetcher.mock.calls[0][0]);
  expect(url.hostname).toBe("api.open-meteo.com");
  expect(url.searchParams.get("start_date")).toBe("2026-06-30");
});

it("caches a confirmed cold night", async () => {
  vi.stubEnv("MOCK_WEATHER", "0");
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-13T12:00:00Z"));

  const fetcher = vi.fn().mockResolvedValue(Response.json({
    hourly: {
      time: [Date.parse("2026-12-13T05:00:00Z") / 1000],
      temperature_2m: [50],
    },
  }));

  const since = "2026-12-12T10:00:00Z";

  expect(await coldNightSince(since, { fetchImpl: fetcher })).toBe(true);
  expect(await coldNightSince(since, { fetchImpl: fetcher })).toBe(true);
  expect(fetcher).toHaveBeenCalledTimes(1);
});
