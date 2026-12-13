import express from "express";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { afterEach, expect, it, vi } from "vitest";
import { createStore, memoryBackend } from "../lib/store.ts";
import { sampleIssue } from "../lib/testing.ts";
import { createCronRouter } from "./cron.ts";
import scheduledTick, { config } from "../../functions/tick.mts";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

it("authenticates, saves eligible issues, publishes once, and skips closed issues on retry", async () => {
  const store = createStore(memoryBackend());
  const fixedAt = "2025-01-01T00:00:00Z";
  await store.putIssue(sampleIssue({ status: "fixed_pending", attempts: [{ n: 1, startedAt: fixedAt, fixedAt }] }));
  await store.putIssue(sampleIssue({ id: "open" }));
  await store.putIssue(sampleIssue({ id: "closed", status: "confirmed" }));
  const publish = vi.fn();
  const app = express().use("/api", createCronRouter({ getStore: async () => store, publish }));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/cron/tick`;
    const post = () => fetch(url, { method: "POST", headers: { authorization: "Bearer test-secret" } });
    vi.stubEnv("CRON_SECRET", "");
    expect((await post()).ok).toBe(false);
    vi.stubEnv("CRON_SECRET", "test-secret");
    expect((await fetch(url, { method: "POST" })).status).toBe(401);
    expect(publish).not.toHaveBeenCalled();
    expect(await (await post()).json()).toMatchObject({ scanned: 2, changed: 1 });
    expect((await store.getIssue("issue-1"))?.status).toBe("not_disputed");
    expect(await (await post()).json()).toMatchObject({ scanned: 1, changed: 0 });
    expect(publish).toHaveBeenCalledTimes(1);
  } finally {
    await new Promise<void>(done => server.close(() => done()));
  }
});

it("schedules an authenticated POST every fifteen minutes and surfaces failures", async () => {
  vi.stubEnv("URL", "https://example.test");
  vi.stubEnv("CRON_SECRET", "test-secret");
  const send = vi.fn().mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(new Response(null, { status: 503 }));
  vi.stubGlobal("fetch", send);
  expect(config.schedule).toBe("*/15 * * * *");
  await scheduledTick();
  expect(String(send.mock.calls[0][0])).toBe("https://example.test/api/cron/tick");
  expect(send.mock.calls[0][1]).toMatchObject({ method: "POST", headers: { authorization: "Bearer test-secret" } });
  await expect(scheduledTick()).rejects.toThrow(/503/);
});

it("preserves concurrent resident updates and retries weather failures independently", async () => {
  const store = createStore(memoryBackend());
  const fixedAt = "2025-01-01T00:00:00Z";
  const pending = sampleIssue({
    id: "disputed", category: "heat_hot_water", status: "fixed_pending",
    attempts: [{ n: 1, startedAt: fixedAt, fixedAt }],
  });
  await store.putIssue(pending);
  await store.putIssue({ ...pending, id: "weather-outage" });
  await store.putIssue({ ...pending, id: "plumbing", category: "plumbing" });
  const publish = vi.fn();
  const weather = vi.fn()
    .mockImplementationOnce(async () => {
      await store.putIssue({ ...pending, status: "claimed", attempts: [
        { ...pending.attempts[0], outcome: "still_leaking" },
        { n: 2, startedAt: new Date().toISOString() },
      ] });
      return true;
    })
    .mockRejectedValueOnce(new Error("Weather unavailable"))
    .mockResolvedValueOnce(true);
  vi.stubEnv("CRON_SECRET", "test-secret");
  const app = express().use("/api", createCronRouter({ getStore: async () => store, publish, coldNightSince: weather }));
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/cron/tick`;
    const post = () => fetch(url, { method: "POST", headers: { authorization: "Bearer test-secret" } });
    const first = await post();
    expect(first.status).toBe(503);
    expect(await first.json()).toEqual({ scanned: 3, changed: 1, failed: 1 });
    expect((await store.getIssue("disputed"))?.attempts.at(-1)?.n).toBe(2);
    expect((await store.getIssue("weather-outage"))?.status).toBe("fixed_pending");
    expect(await (await post()).json()).toEqual({ scanned: 2, changed: 1, failed: 0 });
    expect(publish.mock.calls.map(([issue]) => issue.id)).toEqual(["plumbing", "weather-outage"]);
  } finally {
    await new Promise<void>(done => server.close(() => done()));
  }
});
