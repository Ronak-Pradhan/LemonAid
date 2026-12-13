import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createCronRouter, type TickSummary } from "./cron.ts";
import { createIssueService } from "../lib/issuesService.ts";
import { createStore, memoryBackend } from "../lib/store.ts";
import { sampleIssue } from "../lib/testing.ts";
import type { RepairIssue } from "../../../shared/contract.ts";

const NOW = new Date("2026-12-16T15:00:00.000Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3600 * 1000).toISOString();

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

async function start(secret: string | undefined, issues: RepairIssue[] = []) {
  const store = createStore(memoryBackend());
  for (const i of issues) await store.putIssue(i);
  const publish = vi.fn<(issue: RepairIssue) => void>();
  const coldNightSince = vi.fn(async () => false);
  const service = createIssueService({ getStore: async () => store, hub: { publish }, coldNightSince, now: () => NOW });
  const app = express();
  app.use("/api", createCronRouter({ getStore: async () => store, service, secret: () => secret }));
  server = app.listen(0);
  await new Promise((r) => server!.once("listening", r));
  const url = `http://127.0.0.1:${(server!.address() as AddressInfo).port}/api/cron/tick`;
  return { url, store, publish, coldNightSince };
}

const pendingFor = (id: string, fixedHoursAgo: number, extra: Partial<RepairIssue> = {}) =>
  sampleIssue({
    id,
    status: "fixed_pending",
    claimedAt: hoursAgo(100),
    attempts: [{ n: 1, startedAt: hoursAgo(100), fixedAt: hoursAgo(fixedHoursAgo) }],
    ...extra,
  });

describe("POST /api/cron/tick", () => {
  it("returns 401 without the right CRON_SECRET", async () => {
    const { url } = await start("s3cret-value");
    expect((await fetch(url, { method: "POST" })).status).toBe(401);
    expect((await fetch(url, { method: "POST", headers: { authorization: "Bearer wrong" } })).status).toBe(401);
    const ok = await fetch(url, { method: "POST", headers: { authorization: "Bearer s3cret-value" } });
    expect(ok.status).toBe(200);
  });

  it("without a CRON_SECRET only allows direct localhost calls", async () => {
    const { url } = await start(undefined);
    expect((await fetch(url, { method: "POST" })).status).toBe(200);
    const proxied = await fetch(url, { method: "POST", headers: { "x-forwarded-for": "203.0.113.9" } });
    expect(proxied.status).toBe(401);
  });

  it("tick saves and publishes only changed issues", async () => {
    const due = pendingFor("due", 73);
    const fresh = pendingFor("fresh", 10);
    const heat = pendingFor("heat", 80, { category: "heat_hot_water", hpdClass: "C" });
    const closed = sampleIssue({ id: "closed", status: "confirmed" });
    const { url, store, publish, coldNightSince } = await start("k", [due, fresh, heat, closed]);

    const res = await fetch(url, { method: "POST", headers: { authorization: "Bearer k" } });
    const summary = (await res.json()) as TickSummary;

    expect(summary).toMatchObject({ checked: 3, changed: ["due"], failed: [] });
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls[0][0]).toMatchObject({ id: "due", status: "not_disputed" });
    expect((await store.getIssue("due"))!.status).toBe("not_disputed");
    expect(await store.getIssue("fresh")).toEqual(fresh);
    expect(await store.getIssue("heat")).toEqual(heat); // no cold night yet
    expect(coldNightSince).toHaveBeenCalledWith(heat.attempts[0].fixedAt);

    // A second tick finds nothing new.
    const again = (await (await fetch(url, { method: "POST", headers: { authorization: "Bearer k" } })).json()) as TickSummary;
    expect(again.changed).toEqual([]);
    expect(publish).toHaveBeenCalledTimes(1);
  });
});
