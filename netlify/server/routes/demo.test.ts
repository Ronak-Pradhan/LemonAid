import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createDemoRouter } from "./demo.ts";
import { createIssueService } from "../lib/issuesService.ts";
import { createStore, memoryBackend } from "../lib/store.ts";
import { sampleIssue } from "../lib/testing.ts";
import type { IssueResponse, RepairIssue } from "../../../shared/contract.ts";

const NOW = new Date("2026-12-13T06:00:00.000Z");
const H = 3600_000;
const ago = (hours: number) => new Date(NOW.getTime() - hours * H).toISOString();

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

/** A record seeded "just now": letter sent, claimed, attempt 1 fixed a minute ago. */
function seeded(): RepairIssue {
  return sampleIssue({
    createdAt: ago(0.1),
    noticeSentAt: ago(0.09),
    claimedAt: ago(0.05),
    status: "fixed_pending",
    attempts: [{ n: 1, startedAt: ago(0.05), fixedAt: ago(0.02), afterPhotoUrl: "/api/photos/a" }],
    events: [
      { at: ago(0.1), actor: "tenant", kind: "created", text: "Created." },
      { at: ago(0.09), actor: "tenant", kind: "notice.sent", text: "Letter sent." },
      { at: ago(0.05), actor: "landlord", kind: "claimed", text: "Claimed." },
      { at: ago(0.02), actor: "landlord", kind: "attempt.after_photo", text: "Passed." },
    ],
  });
}

async function start(secret: string | undefined) {
  const store = createStore(memoryBackend());
  await store.putIssue(seeded());
  const publish = vi.fn();
  const service = createIssueService({ getStore: async () => store, hub: { publish }, coldNightSince: async () => false, now: () => NOW });
  const app = express();
  app.use(express.json());
  app.use("/api", createDemoRouter({ service, secret: () => secret }));
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found." });
  });
  server = app.listen(0);
  await new Promise((r) => server!.once("listening", r));
  const base = `http://127.0.0.1:${(server!.address() as AddressInfo).port}/api`;
  const backdate = (hours: unknown, auth?: string, id = "issue-1") =>
    fetch(`${base}/demo/backdate/${id}`, {
      method: "POST",
      headers: { "content-type": "application/json", ...(auth ? { authorization: auth } : {}) },
      body: JSON.stringify({ hours }),
    });
  return { store, publish, backdate };
}

const times = (i: RepairIssue) => [
  i.createdAt,
  i.noticeSentAt!,
  i.claimedAt!,
  ...i.events.map((e) => e.at),
  ...i.attempts.flatMap((a) => [a.startedAt, a.fixedAt!]),
];

describe("POST /api/demo/backdate/:id", () => {
  it("does not exist without DEMO_SECRET (404, record untouched)", async () => {
    const { store, backdate } = await start(undefined);
    const res = await backdate(24, "Bearer anything");
    expect(res.status).toBe(404);
    expect(await store.getIssue("issue-1")).toEqual(seeded());
  });

  it("refuses a wrong or missing secret with 401", async () => {
    const { store, backdate } = await start("s3cret");
    expect((await backdate(24, "Bearer wrong")).status).toBe(401);
    expect((await backdate(24, "s3cret")).status).toBe(401);
    expect((await backdate(24)).status).toBe(401);
    expect(await store.getIssue("issue-1")).toEqual(seeded());
  });

  it("checks hours and the record id", async () => {
    const { backdate } = await start("s3cret");
    for (const bad of [0, -5, "24", Number.NaN, 24 * 61]) expect((await backdate(bad, "Bearer s3cret")).status).toBe(400);
    expect((await backdate(24, "Bearer s3cret", "nope")).status).toBe(404);
  });

  it("moves every time back by exactly N hours, keeps the order, marks it demo and publishes", async () => {
    const { store, publish, backdate } = await start("s3cret");
    const res = await backdate(30, "Bearer s3cret");
    expect(res.status).toBe(200);
    const body = (await res.json()) as IssueResponse;
    const saved = (await store.getIssue("issue-1"))!;
    const before = times(seeded());
    const after = times(saved);
    expect(after.map((t, i) => Date.parse(before[i]) - Date.parse(t))).toEqual(before.map(() => 30 * H));
    const order = (list: string[]) => list.map((t) => Date.parse(t));
    expect(order(saved.events.map((e) => e.at))).toEqual([...order(saved.events.map((e) => e.at))].sort((a, b) => a - b));
    expect(saved.demo).toBe(true);
    expect(saved.status).toBe("fixed_pending");
    expect(body.issue.demo).toBe(true);
    expect(body.issue.clock?.sinceNoticeHours).toBeCloseTo(30.09, 1);
    expect(JSON.stringify(body)).not.toContain(saved.landlordToken);
    expect(publish).toHaveBeenCalledTimes(1);
  });

  it("re-resolves the status: 72 hours after a fix with no dispute, it closes as not disputed", async () => {
    const { store, backdate } = await start("s3cret");
    const res = await backdate(72, "Bearer s3cret");
    const body = (await res.json()) as IssueResponse;
    expect(body.issue.status).toBe("not_disputed");
    const saved = (await store.getIssue("issue-1"))!;
    expect(saved.attempts[0].outcome).toBe("not_disputed");
    expect(saved.events.at(-1)).toMatchObject({ kind: "attempt.not_disputed", at: NOW.toISOString() });
  });

  it("keeps a fix pending while the 72 hours are still running", async () => {
    const { backdate } = await start("s3cret");
    const body = (await (await backdate(71, "Bearer s3cret")).json()) as IssueResponse;
    expect(body.issue.status).toBe("fixed_pending");
  });
});
