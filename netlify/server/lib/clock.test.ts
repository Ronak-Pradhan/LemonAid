import { describe, expect, it, vi } from "vitest";
import { clockState, hpdClassFor, resolveStatus } from "./clock.ts";
import { sampleIssue } from "./testing.ts";
import type { IssueStatus } from "../../../shared/contract.ts";

const fixedAt = "2026-12-10T03:00:00Z";
const deadline = new Date("2026-12-13T03:00:00Z");
const pending = sampleIssue({ status: "fixed_pending", attempts: [{ n: 1, startedAt: fixedAt, fixedAt }] });

describe("repair clock", () => {
  it("starts at documented notice and clamps future timestamps", () => {
    expect(clockState(pending, deadline).sinceNoticeHours).toBe(0);
    expect(clockState({ ...pending, noticeSentAt: "2026-12-13T01:30:00Z" }, deadline).sinceNoticeHours).toBe(1.5);
    expect(clockState({ ...pending, noticeSentAt: "2026-12-14T00:00:00Z" }, deadline).sinceNoticeHours).toBe(0);
  });

  it("shows heat in season as likely Class C if cited", () => {
    const hpdClass = hpdClassFor("heat_hot_water", "low");
    expect(hpdClass).toBe("C");
    expect(clockState(sampleIssue({ category: "heat_hot_water", hpdClass }), deadline).ifCitedText).toMatch(/if cited.*class C/i);
  });

  it.each(["open", "claimed", "fixed_pending", "confirmed", "not_disputed", "escalated"] as IssueStatus[])(
    "labels the target as ours and gives a next action for %s", (status) => {
      const state = clockState({ ...pending, status }, deadline);
      expect(state.targetLabel).toMatch(/our target.*7 days/i);
      expect(state.nextAction).toBeTruthy();
      expect(state.attempts).toBe(1);
    },
  );

  it("closes exactly at 72 hours and records the outcome once", async () => {
    const weather = vi.fn();
    expect(await resolveStatus(pending, new Date(+deadline - 1), weather)).toEqual(pending);
    const closed = await resolveStatus(pending, deadline, weather);
    expect(closed.status).toBe("not_disputed");
    expect(closed.attempts[0].outcome).toBe("not_disputed");
    expect(closed.events).toHaveLength(1);
    expect(await resolveStatus(closed, deadline, weather)).toEqual(closed);
    expect(weather).not.toHaveBeenCalled();
  });

  it("waits for a cold night since the current heat repair", async () => {
    const issue = { ...pending, category: "heat_hot_water" as const };
    const weather = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    expect(await resolveStatus(issue, deadline, weather)).toEqual(issue);
    expect((await resolveStatus(issue, deadline, weather)).status).toBe("not_disputed");
    expect(weather).toHaveBeenCalledWith(fixedAt);
  });
});
