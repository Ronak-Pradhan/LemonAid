import { describe, expect, it } from "vitest";
import type { IssueEvent } from "../../../shared/contract.ts";
import { forRole } from "./roleView.ts";
import { sampleIssue } from "./testing.ts";

const ev = (kind: string, text: string, params?: IssueEvent["params"]): IssueEvent => ({ at: "2026-12-12T16:00:00.000Z", actor: kind.startsWith("string.") ? "system" : "tenant", kind, text, ...(params ? { params } : {}) });

const prepped = sampleIssue({
  status: "escalated",
  claimedAt: "2026-12-12T15:30:00.000Z",
  escalation: { runId: "replay-1", stoppedAt: "review" },
  events: [
    ev("notice.sent", "Resident sent the repair letter."),
    ev("string.started", "Started the demo replay.", { replay: true }),
    ev("string.step", "Filled in the building address.", { step: "address" }),
    ev("string.step", "Stopped at Review. Nothing was submitted.", { step: "review" }),
  ],
});

describe("forRole: the 311 practice run is the resident's private prep (issue #7)", () => {
  it("keeps everything on the tenant's own record", () => {
    expect(forRole(prepped, "tenant")).toBe(prepped);
  });

  it("never shows the landlord the practice steps or the session", () => {
    const view = forRole(prepped, "landlord");
    expect(view.events.map((e) => e.kind)).toEqual(["notice.sent"]);
    expect(view.escalation).toBeUndefined();
    expect(JSON.stringify(view)).not.toContain("building address");
    // The landlord may know the resident prepared a complaint (the proof package says so too).
    expect(view.status).toBe("escalated");
  });

  it("shows the pro neither the steps nor that a complaint exists", () => {
    const view = forRole(prepped, "pro");
    expect(view.events.map((e) => e.kind)).toEqual(["notice.sent"]);
    expect(view.escalation).toBeUndefined();
    expect(view.status).toBe("claimed");
    expect(forRole({ ...prepped, claimedAt: undefined }, "pro").status).toBe("open");
  });

  it("leaves records without a practice run untouched in content", () => {
    const plain = sampleIssue({ status: "claimed", events: [ev("claimed", "Landlord claimed the repair.")] });
    expect(forRole(plain, "landlord")).toEqual(plain);
    expect(forRole(plain, "pro")).toEqual(plain);
  });
});
