import { afterEach, describe, expect, it, vi } from "vitest";
import { clockState, hpdClassFor, inHeatSeason } from "./clock.ts";
import { coldNightSince, resetWeatherCache } from "./weather.ts";
import { sampleIssue } from "./testing.ts";
import type { Category, IssueStatus, RepairIssue, Severity } from "../../../shared/contract.ts";
import { CATEGORIES } from "../../../shared/contract.ts";

const HOUR = 3600 * 1000;
const NOTICE = "2026-12-12T15:00:00.000Z";
const after = (hours: number) => new Date(Date.parse(NOTICE) + hours * HOUR);

function heatIssue(overrides: Partial<RepairIssue> = {}): RepairIssue {
  return sampleIssue({
    category: "heat_hot_water",
    hpdClass: "C",
    detected: [{ category: "heat_hot_water", label: "No heat", severity: "high", evidence: "Radiator cold", confidence: 0.9 }],
    noticeSentAt: NOTICE,
    ...overrides,
  });
}

describe("repair clock", () => {
  it('heat in season is class C with "if cited" text', () => {
    expect(inHeatSeason(new Date("2026-12-13T05:00:00Z"))).toBe(true);
    expect(inHeatSeason(new Date("2026-07-01T16:00:00Z"))).toBe(false);
    expect(hpdClassFor("heat_hot_water", "low")).toBe("C");

    const winter = clockState(heatIssue(), after(5));
    expect(winter.hpdClass).toBe("C");
    expect(winter.ifCitedText).toMatch(/if cited/i);
    expect(winter.ifCitedText).toMatch(/class C/);
    expect(winter.ifCitedText).toMatch(/heat season/i);

    // Out of season heat is not required, but hot water still is.
    const summer = clockState(heatIssue({ noticeSentAt: "2026-07-01T16:00:00Z" }), new Date("2026-07-02T16:00:00Z"));
    expect(summer.hpdClass).toBe("C");
    expect(summer.ifCitedText).toMatch(/if cited/i);
    expect(summer.ifCitedText).toMatch(/hot water/i);
  });

  it('targetLabel always says "our target"', () => {
    const statuses: IssueStatus[] = ["open", "claimed", "fixed_pending", "confirmed", "not_disputed", "escalated"];
    const severities: Severity[] = ["low", "medium", "high"];
    for (const category of CATEGORIES as readonly Category[]) {
      for (const severity of severities) {
        for (const status of statuses) {
          for (const noticeSentAt of [undefined, NOTICE]) {
            const issue = sampleIssue({
              category,
              status,
              noticeSentAt,
              detected: [{ category, label: "x", severity, evidence: "x", confidence: 0.8 }],
              attempts: status === "open" ? [] : [{ n: 1, startedAt: NOTICE, fixedAt: status === "claimed" ? undefined : NOTICE }],
            });
            for (const hours of [0, 30, 24 * 40]) {
              const c = clockState(issue, after(hours));
              expect(c.targetLabel).toMatch(/^Our target/);
              expect(c.ifCitedText).toMatch(/if cited/i);
              expect(`${c.targetLabel} ${c.ifCitedText} ${c.nextAction}`).not.toMatch(/—/);
              expect(`${c.targetLabel} ${c.ifCitedText}`).not.toMatch(/\b(law requires|legal deadline|must fix)\b/i);
            }
          }
        }
      }
    }
  });

  it("counts hours since the notice and attempts, and says what happens next", () => {
    const before = clockState(sampleIssue(), after(1));
    expect(before.sinceNoticeHours).toBe(0);
    expect(before.nextAction).toMatch(/letter/i);

    const open = clockState(sampleIssue({ noticeSentAt: NOTICE }), after(30.25));
    expect(open.sinceNoticeHours).toBe(30.3);
    expect(open.attempts).toBe(0);
    expect(open.nextAction).toMatch(/claim/i);
    expect(open.targetLabel).toBe("Our target: fixed within 7 days of the letter (by Dec 19, 10:00 AM). 1 day 6 hours so far.");

    const second = sampleIssue({
      noticeSentAt: NOTICE,
      status: "claimed",
      attempts: [
        { n: 1, startedAt: NOTICE, fixedAt: NOTICE, outcome: "still_leaking" },
        { n: 2, startedAt: after(80).toISOString() },
      ],
    });
    const c = clockState(second, after(81));
    expect(c.attempts).toBe(2);
    expect(c.nextAction).toMatch(/attempt 2/i);

    const late = clockState(sampleIssue({ noticeSentAt: NOTICE, status: "claimed", attempts: [{ n: 1, startedAt: NOTICE }] }), after(24 * 9));
    expect(late.targetLabel).toBe("Our target: fixed within 7 days of the letter. Missed: 9 days so far.");

    const pending = clockState(heatIssue({ status: "fixed_pending", attempts: [{ n: 1, startedAt: NOTICE, fixedAt: after(2).toISOString() }] }), after(3));
    expect(pending.nextAction).toMatch(/72 hours/);
    expect(pending.nextAction).toMatch(/55F/);

    const closed = clockState(sampleIssue({ noticeSentAt: NOTICE, status: "not_disputed", attempts: [{ n: 1, startedAt: NOTICE, fixedAt: after(20).toISOString(), outcome: "not_disputed" }] }), after(200));
    expect(closed.nextAction).toMatch(/not disputed/i);
    expect(closed.targetLabel).toBe("Our target: fixed within 7 days of the letter. Marked fixed after 20 hours, within the target.");
  });

  it("maps categories to HPD classes from severity", () => {
    expect(hpdClassFor("lead_paint", "low")).toBe("C");
    expect(hpdClassFor("pests", "medium")).toBe("C");
    expect(hpdClassFor("pests", "low")).toBe("B");
    expect(hpdClassFor("mold_leak", "high")).toBe("B");
    expect(hpdClassFor("electrical", "high")).toBe("C");
    expect(hpdClassFor("electrical", "medium")).toBe("B");
    expect(hpdClassFor("other", "medium")).toBe("A");
    expect(hpdClassFor("other", "high")).toBe("B");
  });
});

describe("coldNightSince", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetWeatherCache();
  });

  // fixtures/weather/nyc-hourly.json starts Dec 8 00:00 New York time (05:00 UTC).
  const DEC8 = "2026-12-08T05:00:00.000Z";
  const nyTime = (day: number, hour: number) => new Date(Date.parse(DEC8) + ((day - 8) * 24 + hour) * HOUR);

  it("coldNightSince true when a night reading is 55F or below", async () => {
    vi.stubEnv("MOCK_WEATHER", "1");
    // Night 1 never drops to 55F; the 54F readings are at 6-7 AM, which is daytime.
    expect(await coldNightSince(DEC8, { now: nyTime(9, 12) })).toBe(false);
    // Night 2 hits exactly 55F at 10 PM.
    expect(await coldNightSince(DEC8, { now: nyTime(9, 22.5) })).toBe(true);
    // Readings before the fix do not count.
    expect(await coldNightSince(nyTime(10, 6).toISOString(), { now: nyTime(10, 12) })).toBe(false);
  });

  it("uses Open-Meteo when not mocked and ignores forecast hours", async () => {
    vi.stubEnv("MOCK_WEATHER", "");
    const since = Date.parse("2027-01-10T05:00:00Z"); // Jan 10 00:00 in New York
    const time = Array.from({ length: 48 }, (_, i) => since / 1000 + i * 3600);
    const temperature_2m = time.map((_, i) => (i === 24 + 23 ? 30 : 60)); // cold only at 11 PM on Jan 11
    const fetchImpl = vi.fn(async (_url: string | URL | Request) => Response.json({ hourly: { time, temperature_2m } }));

    expect(await coldNightSince(new Date(since).toISOString(), { now: new Date(since + 30 * HOUR), fetchImpl })).toBe(false);
    resetWeatherCache();
    expect(await coldNightSince(new Date(since).toISOString(), { now: new Date(since + 48 * HOUR), fetchImpl })).toBe(true);

    const url = new URL(String(fetchImpl.mock.calls[0][0]));
    expect(url.origin).toBe("https://api.open-meteo.com");
    expect(url.searchParams.get("latitude")).toBe("40.7829");
    expect(url.searchParams.get("longitude")).toBe("-73.9654");
    expect(url.searchParams.get("temperature_unit")).toBe("fahrenheit");
    expect(url.searchParams.get("timezone")).toBe("America/New_York");
    expect(url.searchParams.get("start_date")).toBe("2027-01-10");
  });

  it("falls back to the fixture when the network fails", async () => {
    vi.stubEnv("MOCK_WEATHER", "");
    const fetchImpl = vi.fn(async () => {
      throw new Error("offline");
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await coldNightSince(DEC8, { now: nyTime(9, 23), fetchImpl })).toBe(true);
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });
});

describe("clock on the wire", () => {
  it("every public issue carries the clock and no tokens", async () => {
    const { toPublic } = await import("./realtime.ts");
    const pub = toPublic(sampleIssue({ noticeSentAt: NOTICE }), after(2));
    expect(pub.clock?.sinceNoticeHours).toBe(2);
    expect(pub.clock?.targetLabel).toMatch(/^Our target/);
    expect("landlordToken" in pub).toBe(false);
    expect("proToken" in pub).toBe(false);
  });
});
