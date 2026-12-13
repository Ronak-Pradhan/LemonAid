import { describe, expect, it, vi } from "vitest";
import { confirmFix, markStillLeaking, recordAfterPhoto, resolveStatus } from "./attempts.ts";
import { sampleIssue } from "./testing.ts";
import type { PrecheckResult, RepairIssue } from "../../../shared/contract.ts";

const HOUR = 3600 * 1000;
const FIXED_AT = "2026-12-12T15:00:00.000Z";
const at = (hoursAfterFix: number) => new Date(Date.parse(FIXED_AT) + hoursAfterFix * HOUR);
const never = async () => false;

function pendingIssue(overrides: Partial<RepairIssue> = {}): RepairIssue {
  return sampleIssue({
    status: "fixed_pending",
    claimedAt: "2026-12-12T10:00:00.000Z",
    attempts: [{ n: 1, startedAt: "2026-12-12T10:00:00.000Z", afterPhotoUrl: "/api/photos/after", fixedAt: FIXED_AT }],
    ...overrides,
  });
}

const passed: PrecheckResult = {
  sameSpot: true,
  problemGone: true,
  pass: true,
  reasons: ["Same spot as the before photo."],
};

describe("resolveStatus", () => {
  it("fixed_pending becomes not_disputed after 72h", async () => {
    const issue = pendingIssue();

    const early = await resolveStatus(issue, at(71.9), never);
    expect(early.status).toBe("fixed_pending");
    expect(early).toBe(issue); // unchanged issues come back as the same object

    const late = await resolveStatus(issue, at(72), never);
    expect(late.status).toBe("not_disputed");
    expect(late.attempts[0].outcome).toBe("not_disputed");
    expect(late.events).toHaveLength(1);
    expect(late.events[0]).toMatchObject({ actor: "system", kind: "attempt.not_disputed" });
    expect(late.events[0].text).toMatch(/not disputed/i);
    expect(late.events[0].text).not.toMatch(/confirmed by the resident/i);
    expect(issue.status).toBe("fixed_pending"); // input untouched
  });

  it("heat issue stays fixed_pending until a cold night", async () => {
    const issue = pendingIssue({ category: "heat_hot_water", hpdClass: "C" });
    const coldNight = vi.fn(async () => false);

    const warm = await resolveStatus(issue, at(100), coldNight);
    expect(warm.status).toBe("fixed_pending");
    expect(coldNight).toHaveBeenCalledWith(FIXED_AT);

    coldNight.mockResolvedValue(true);
    const cold = await resolveStatus(issue, at(100), coldNight);
    expect(cold.status).toBe("not_disputed");
    expect(cold.events.at(-1)?.text).toMatch(/55/);

    // Never asks about the weather before the 72 hours are up.
    coldNight.mockClear();
    await resolveStatus(issue, at(10), coldNight);
    expect(coldNight).not.toHaveBeenCalled();
  });

  it("leaves confirmed and claimed issues alone", async () => {
    const confirmed = pendingIssue({ status: "confirmed" });
    expect(await resolveStatus(confirmed, at(500), never)).toBe(confirmed);
    const claimed = sampleIssue({ status: "claimed", attempts: [{ n: 1, startedAt: FIXED_AT }] });
    expect(await resolveStatus(claimed, at(500), never)).toBe(claimed);
  });
});

describe("attempt actions", () => {
  it("still_leaking opens attempt n+1", () => {
    const next = markStillLeaking(pendingIssue(), "tenant", at(5));
    expect(next.status).toBe("claimed");
    expect(next.attempts).toHaveLength(2);
    expect(next.attempts[0].outcome).toBe("still_leaking");
    expect(next.attempts[1]).toEqual({ n: 2, startedAt: at(5).toISOString() });
    expect(next.events).toHaveLength(1);
    expect(next.events[0]).toMatchObject({ actor: "tenant", kind: "attempt.still_leaking" });
    expect(next.events[0].text).toContain("Attempt 2");
  });

  it("confirm before 72h sets confirmed", () => {
    const next = confirmFix(pendingIssue(), "tenant", at(3));
    expect(next.status).toBe("confirmed");
    expect(next.attempts[0].outcome).toBe("confirmed");
    expect(next.events).toHaveLength(1);
    expect(next.events[0]).toMatchObject({ actor: "tenant", kind: "attempt.confirmed" });
    expect(next.events[0].text).toMatch(/confirmed by the resident/i);
  });

  it("only the tenant can dispute or confirm, and only while a fix is pending", () => {
    expect(() => confirmFix(pendingIssue(), "landlord", at(1))).toThrow(expect.objectContaining({ status: 403 }));
    expect(() => markStillLeaking(pendingIssue(), "landlord", at(1))).toThrow(expect.objectContaining({ status: 403 }));
    const claimed = sampleIssue({ status: "claimed", attempts: [{ n: 1, startedAt: FIXED_AT }] });
    expect(() => confirmFix(claimed, "tenant", at(1))).toThrow(expect.objectContaining({ status: 409 }));
    expect(() => markStillLeaking(claimed, "tenant", at(1))).toThrow(expect.objectContaining({ status: 409 }));
  });

  it("a passing after-photo marks the attempt fixed; a failing one keeps the status and the reasons", () => {
    const claimed = sampleIssue({ status: "claimed", attempts: [{ n: 1, startedAt: FIXED_AT }] });

    const failed = recordAfterPhoto(
      claimed,
      "landlord",
      { photoUrl: "/api/photos/x", precheck: { ...passed, sameSpot: false, pass: false, reasons: ["Different room."] } },
      at(1),
    );
    expect(failed.status).toBe("claimed");
    expect(failed.attempts[0].fixedAt).toBeUndefined();
    expect(failed.attempts[0].precheck?.reasons).toEqual(["Different room."]);
    expect(failed.events).toHaveLength(1);
    expect(failed.events[0].text).toBe(
      "Landlord sent the after-photo for attempt 1. It did not pass the photo check: it does not show the same spot as the before photo.",
    );

    const ok = recordAfterPhoto(failed, "landlord", { photoUrl: "/api/photos/y", precheck: passed }, at(2));
    expect(ok.status).toBe("fixed_pending");
    expect(ok.attempts[0]).toMatchObject({ afterPhotoUrl: "/api/photos/y", fixedAt: at(2).toISOString() });
    expect(ok.events).toHaveLength(2);
    expect(ok.events[1].text).toMatch(/72 hours/);

    expect(() => recordAfterPhoto(claimed, "tenant", { photoUrl: "/x", precheck: passed }, at(1))).toThrow(
      expect.objectContaining({ status: 403 }),
    );
    expect(() => recordAfterPhoto(ok, "landlord", { photoUrl: "/x", precheck: passed }, at(3))).toThrow(
      expect.objectContaining({ status: 409 }),
    );
  });
});
