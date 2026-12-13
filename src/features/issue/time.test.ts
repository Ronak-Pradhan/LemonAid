import { describe, expect, it } from "vitest";
import type { Attempt, IssueEvent } from "@shared/contract";
import { clockStop, elapsed, parts, perDayUsd } from "./time.ts";

const NOW = Date.parse("2026-12-13T12:00:00Z");
const ago = (secs: number) => new Date(NOW - secs * 1000).toISOString();

describe("repair clock time", () => {
  it("spells units so minutes can't be read as months", () => {
    expect(elapsed(ago(60), NOW)).toBe("1 min");
    expect(elapsed(ago(3 * 3600 + 12 * 60), NOW)).toBe("3 h 12 min");
    expect(elapsed(ago(6 * 86_400 + 14 * 3600), NOW)).toBe("6 d 14 h");
  });
  it("never prints 0 min: under a minute says so, in the reader's language", () => {
    expect(elapsed(ago(0), NOW)).toBe("under 1 min");
    expect(elapsed(ago(59), NOW)).toBe("under 1 min");
    expect(elapsed(ago(20), NOW, "es")).toBe("menos de 1 min");
    expect(elapsed(ago(-30), NOW)).toBe("under 1 min");
  });
  it("stops the clock at the fix that closed the record, and only then", () => {
    const attempts: Attempt[] = [{ n: 1, startedAt: ago(9000), fixedAt: ago(3600) }];
    const events: IssueEvent[] = [];
    expect(clockStop({ status: "confirmed", attempts, events })).toBe(ago(3600));
    expect(clockStop({ status: "not_disputed", attempts, events })).toBe(ago(3600));
    expect(clockStop({ status: "claimed", attempts, events })).toBeUndefined();
  });
  it("pauses the clock at the fix while the resident checks it, and resumes on a dispute", () => {
    const fixed: Attempt[] = [{ n: 1, startedAt: ago(9000), fixedAt: ago(3600) }];
    expect(clockStop({ status: "fixed_pending", attempts: fixed, events: [] })).toBe(ago(3600));
    // Disputed: attempt 2 starts and the clock runs again (from the letter, so no time is lost).
    const disputed: Attempt[] = [{ ...fixed[0], outcome: "still_leaking" }, { n: 2, startedAt: ago(1800) }];
    expect(clockStop({ status: "claimed", attempts: disputed, events: [] })).toBeUndefined();
    // Attempt 2 fixed: paused again at the new fix.
    const fixedAgain: Attempt[] = [disputed[0], { n: 2, startedAt: ago(1800), fixedAt: ago(600) }];
    expect(clockStop({ status: "fixed_pending", attempts: fixedAgain, events: [] })).toBe(ago(600));
  });
  it("splits into d/h/m/s and never goes negative", () => {
    expect(parts(ago(86_400 + 3661), NOW)).toEqual({ d: 1, h: 1, m: 1, s: 1 });
    expect(parts(ago(-500), NOW)).toEqual({ d: 0, h: 0, m: 0, s: 0 });
  });
  it("per-day abatement matches the server formula ($2,400 rent, 15% -> about $11.84)", () => {
    expect(perDayUsd(2400, 15)).toBeCloseTo(11.84, 2);
  });
});
