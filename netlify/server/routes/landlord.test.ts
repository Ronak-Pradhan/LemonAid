import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createLandlordRouter } from "./landlord.ts";
import { createIssueService } from "../lib/issuesService.ts";
import { createStore, memoryBackend } from "../lib/store.ts";
import { sampleIssue } from "../lib/testing.ts";
import type { IssueResponse, ProLinkResponse } from "../../../shared/contract.ts";

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

async function start(overrides: Parameters<typeof sampleIssue>[0] = {}) {
  const store = createStore(memoryBackend());
  const issue = sampleIssue({
    status: "claimed",
    claimedAt: "2026-12-12T16:00:00.000Z",
    attempts: [{ n: 1, startedAt: "2026-12-12T16:00:00.000Z" }],
    ...overrides,
  });
  await store.putIssue(issue);
  const publish = vi.fn();
  const service = createIssueService({
    getStore: async () => store,
    hub: { publish },
    coldNightSince: async () => false,
    now: () => new Date("2026-12-12T18:00:00.000Z"),
  });
  const app = express();
  app.use(express.json());
  app.use("/api", createLandlordRouter(service));
  server = app.listen(0);
  await new Promise((r) => server!.once("listening", r));
  const base = `http://127.0.0.1:${(server!.address() as AddressInfo).port}/api/issues/${issue.id}`;
  return { base, store, issue, publish };
}

function book(url: string, body: unknown = { pro: { name: "Ortiz Plumbing", license: "MP-1234" } }) {
  return fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

describe("POST /api/issues/:id/book-pro", () => {
  it("logs the booking for the landlord and never changes the repair status", async () => {
    const { base, store, issue, publish } = await start();
    const res = await book(`${base}/book-pro?t=${issue.landlordToken}`);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text).not.toContain(issue.landlordToken);
    expect(text).not.toContain(issue.proToken);
    const body = JSON.parse(text) as IssueResponse;
    expect(body.role).toBe("landlord");
    expect(body.issue.status).toBe("claimed");
    const last = body.issue.events.at(-1)!;
    expect(last).toMatchObject({ actor: "landlord", kind: "pro.booked" });
    expect(last.text).toContain("Landlord booked a pro through Bilt (prototype)");
    expect(last.text).toContain("Ortiz Plumbing");
    const saved = (await store.getIssue(issue.id))!;
    expect(saved.status).toBe("claimed");
    expect(saved.attempts).toEqual(issue.attempts);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("refuses the resident, the pro and a wrong token with 403 and changes nothing", async () => {
    const { base, store, issue, publish } = await start();
    for (const q of ["", `?t=${issue.proToken}`, "?t=nope"]) {
      const res = await book(`${base}/book-pro${q}`);
      expect(res.status).toBe(403);
      expect(((await res.json()) as { error: string }).error).toBeTruthy();
    }
    expect((await store.getIssue(issue.id))!.events).toEqual(issue.events);
    expect(publish).not.toHaveBeenCalled();
  });

  it("booking the same pro twice in one attempt logs it once", async () => {
    const { base, store, issue } = await start();
    await book(`${base}/book-pro?t=${issue.landlordToken}`);
    await book(`${base}/book-pro?t=${issue.landlordToken}`);
    const events = (await store.getIssue(issue.id))!.events.filter((e) => e.kind === "pro.booked");
    expect(events).toHaveLength(1);
  });

  it("is refused once the repair is closed", async () => {
    const { base, issue } = await start({ status: "confirmed" });
    const res = await book(`${base}/book-pro?t=${issue.landlordToken}`);
    expect(res.status).toBe(409);
  });

  it("works without a named pro and trims long names", async () => {
    const { base, issue } = await start();
    const res = await book(`${base}/book-pro?t=${issue.landlordToken}`, { pro: { name: "x".repeat(500) } });
    const last = ((await res.json()) as IssueResponse).issue.events.at(-1)!;
    expect(last.text.length).toBeLessThan(260);
    const { base: base2, issue: issue2 } = await start();
    const bare = await book(`${base2}/book-pro?t=${issue2.landlordToken}`, {});
    expect(bare.status).toBe(200);
  });
});

describe("GET /api/issues/:id/pro-link", () => {
  it("gives the landlord the pro job link and nobody else", async () => {
    const { base, issue } = await start();
    const ok = await fetch(`${base}/pro-link?t=${issue.landlordToken}`);
    expect(ok.status).toBe(200);
    expect(((await ok.json()) as ProLinkResponse).proUrl).toBe(`/p/${issue.id}?t=${issue.proToken}`);
    for (const q of ["", `?t=${issue.proToken}`, "?t=nope"]) {
      const res = await fetch(`${base}/pro-link${q}`);
      expect(res.status).toBe(403);
      expect(await res.text()).not.toContain(issue.proToken);
    }
  });

  it("unknown issue is a 404", async () => {
    const { base } = await start();
    const res = await fetch(`${base.replace(/issues\/[^/]+$/, "issues/missing")}/pro-link?t=x`);
    expect(res.status).toBe(404);
  });
});
