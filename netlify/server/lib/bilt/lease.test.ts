import { describe, expect, it } from "vitest";
import { verifyResident } from "./lease.ts";
import { createIssueService } from "../issuesService.ts";
import { createStore, memoryBackend } from "../store.ts";
import { sampleIssue } from "../testing.ts";

describe("verifyResident (Bilt lease prototype)", () => {
  it("match on unit returns VerifiedResident with source bilt_prototype", async () => {
    const resident = await verifyResident("4B");
    expect(resident).toEqual({ leaseId: expect.any(String), unit: "4B", source: "bilt_prototype" });
  });

  it("matches the way people type a unit", async () => {
    expect((await verifyResident(" apt 4b "))?.unit).toBe("4B");
    expect((await verifyResident("#4B"))?.unit).toBe("4B");
  });

  it("returns null when no stand-in lease has that unit", async () => {
    expect(await verifyResident("99Z")).toBeNull();
    expect(await verifyResident("")).toBeNull();
  });
});

describe("confirm with the lease check (T15 wired into the issue service)", () => {
  it("stores verifiedResident and logs the verified sign-off", async () => {
    const store = createStore(memoryBackend());
    const fixedAt = "2026-12-12T17:00:00.000Z";
    await store.putIssue(
      sampleIssue({
        status: "fixed_pending",
        claimedAt: "2026-12-12T16:00:00.000Z",
        attempts: [{ n: 1, startedAt: "2026-12-12T16:00:00.000Z", fixedAt }],
      }),
    );
    const service = createIssueService({
      getStore: async () => store,
      hub: { publish: () => {} },
      coldNightSince: async () => true,
      now: () => new Date("2026-12-12T18:00:00.000Z"),
      verifyResident,
    });

    const { issue } = await service.confirm("issue-1");

    expect(issue.status).toBe("confirmed");
    expect(issue.verifiedResident).toEqual({ leaseId: "lease_demo_4b", unit: "4B", source: "bilt_prototype" });
    expect(issue.events.at(-1)?.text).toContain("Confirmed by the verified resident of Apt 4B (Bilt lease)");
  });
});
