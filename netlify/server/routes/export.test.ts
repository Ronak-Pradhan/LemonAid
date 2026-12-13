import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createExportRouter } from "./export.ts";
import { createIssueService } from "../lib/issuesService.ts";
import { createStore, memoryBackend } from "../lib/store.ts";
import { sampleIssue } from "../lib/testing.ts";
import type { ProofPackage } from "../../../shared/contract.ts";

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

const NOW = new Date("2026-12-12T18:00:00.000Z");

async function start(overrides: Parameters<typeof sampleIssue>[0] = {}) {
  const store = createStore(memoryBackend());
  const issue = sampleIssue({
    status: "fixed_pending",
    noticeSentAt: "2026-12-12T15:05:00.000Z",
    claimedAt: "2026-12-12T16:00:00.000Z",
    attempts: [
      {
        n: 1,
        startedAt: "2026-12-12T16:00:00.000Z",
        afterPhotoUrl: "/api/photos/after",
        precheck: { sameSpot: true, problemGone: true, reused: false, fresh: true, pass: true, reasons: ["Same spot.", "Fixed."] },
        fixedAt: "2026-12-12T17:00:00.000Z",
      },
    ],
    events: [{ at: "2026-12-12T15:00:00.000Z", actor: "tenant", kind: "created", text: "Resident opened a repair record for Apt 4B." }],
    ...overrides,
  });
  await store.putIssue(issue);
  const service = createIssueService({ getStore: async () => store, hub: { publish: vi.fn() }, coldNightSince: async () => false, now: () => NOW });
  const app = express();
  app.use("/api", createExportRouter(service, () => NOW));
  server = app.listen(0);
  await new Promise((r) => server!.once("listening", r));
  const base = `http://127.0.0.1:${(server!.address() as AddressInfo).port}/api/issues`;
  return { base, issue };
}

describe("GET /api/issues/:id/proof", () => {
  it("proof route returns no tokens", async () => {
    const { base, issue } = await start();
    // The resident (no token), the landlord and the pro all get the same package.
    const bodies: string[] = [];
    for (const q of ["", `?t=${issue.landlordToken}`, `?t=${issue.proToken}`]) {
      const res = await fetch(`${base}/${issue.id}/proof${q}`);
      expect(res.status).toBe(200);
      expect(res.headers.get("cache-control")).toContain("no-store");
      const text = await res.text();
      expect(text).not.toContain(issue.landlordToken);
      expect(text).not.toContain(issue.proToken);
      expect(text).not.toMatch(/landlordToken|proToken|\?t=/);
      bodies.push(text);
    }
    expect(new Set(bodies).size).toBe(1);
    const proof = JSON.parse(bodies[0]) as ProofPackage;
    expect(proof.id).toBe(issue.id);
    expect(proof.attempts[0].afterPhotoUrl).toBe("/api/photos/after");
    expect(proof.result.label).toBe("Waiting for the resident");
  });

  it("refuses a wrong token and an unknown issue", async () => {
    const { base, issue } = await start();
    expect((await fetch(`${base}/${issue.id}/proof?t=nope`)).status).toBe(403);
    const missing = await fetch(`${base}/nope/proof`);
    expect(missing.status).toBe(404);
    expect(((await missing.json()) as { error: string }).error).toBeTruthy();
  });
});
