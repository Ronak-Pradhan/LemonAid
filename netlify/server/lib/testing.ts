// Test helpers shared by server tests. Not imported by app code.
import type { RepairIssue } from "../../../shared/contract.ts";

export function sampleIssue(overrides: Partial<RepairIssue> = {}): RepairIssue {
  const id = overrides.id ?? "issue-1";
  return {
    id,
    createdAt: "2026-12-12T15:00:00.000Z",
    address: "123 Demo St, Manhattan, NY",
    unit: "4B",
    lang: "es",
    category: "plumbing",
    hpdClass: "B",
    detected: [],
    beforePhotoUrl: "/api/photos/before",
    landlordToken: `land-${id}`,
    proToken: `pro-${id}`,
    attempts: [],
    events: [],
    stopgaps: [],
    status: "open",
    ...overrides,
  };
}
