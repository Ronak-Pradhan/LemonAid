import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createStopgapRouter, type StopgapCheckout } from "./stopgap.ts";
import { createIssueService } from "../lib/issuesService.ts";
import { createStore, memoryBackend } from "../lib/store.ts";
import { sampleIssue } from "../lib/testing.ts";
import type { IssueResponse, RepairIssue, StopgapStartResponse } from "../../../shared/contract.ts";

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

async function start(overrides: Partial<RepairIssue> = {}, paid = false) {
  const store = createStore(memoryBackend());
  const issue = sampleIssue({
    category: "heat_hot_water",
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
  const checkout: StopgapCheckout = {
    createStopgapSession: vi.fn(async () => ({
      sessionId: "sess_1",
      hostedUrl: "https://staging.biltrewards.com/checkout/sess_1#launchCode=launch_1",
      mode: "staging" as const,
      expiresAt: "2026-12-12T18:30:00.000Z",
    })),
    pollSession: vi.fn(async () => (paid ? ("paid" as const) : ("pending" as const))),
  };
  const app = express();
  app.use(express.json());
  app.use("/api", createStopgapRouter(service, checkout));
  server = app.listen(0);
  await new Promise((r) => server!.once("listening", r));
  const base = `http://127.0.0.1:${(server!.address() as AddressInfo).port}/api/issues/${issue.id}`;
  return { base, store, issue, publish, checkout };
}

function post(url: string, body: unknown = { item: "space_heater" }) {
  return fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
}

describe("stopgap routes", () => {
  it("stopgap does not change issue.status", async () => {
    const { base, store, issue } = await start({}, true);

    const started = await post(`${base}/stopgap?t=${issue.landlordToken}`);
    expect(started.status).toBe(200);
    const body = (await started.json()) as StopgapStartResponse;
    expect(body.issue.status).toBe("claimed");
    expect(body.hostedUrl).toContain("https://staging.biltrewards.com/checkout/sess_1");
    expect(body.issue.stopgaps).toHaveLength(1);
    expect(body.issue.stopgaps[0]).toMatchObject({ item: "space_heater", status: "pending", checkoutSessionId: "sess_1" });

    const polled = await fetch(`${base}/stopgap/${body.stopgap.id}?t=${issue.landlordToken}`);
    const after = (await polled.json()) as IssueResponse;
    expect(after.issue.stopgaps[0].status).toBe("paid");
    expect(after.issue.status).toBe("claimed");

    const saved = (await store.getIssue(issue.id))!;
    expect(saved.status).toBe("claimed");
    expect(saved.attempts).toEqual(issue.attempts);
    expect(saved.events.map((e) => e.kind)).toEqual(["stopgap.sent", "stopgap.paid"]);
    expect(saved.events[0].text).toContain("Landlord sent a space heater through Bilt Checkout");
    expect(saved.events[1].text).toContain("Payment confirmed");
  });

  it("paid only comes from the server poll and is recorded once", async () => {
    const { base, store, issue, checkout } = await start();
    const body = (await (await post(`${base}/stopgap?t=${issue.landlordToken}`, { item: "space_heater", status: "paid" })).json()) as StopgapStartResponse;
    expect(body.issue.stopgaps[0].status).toBe("pending");

    const pending = (await (await fetch(`${base}/stopgap/${body.stopgap.id}?t=${issue.landlordToken}`)).json()) as IssueResponse;
    expect(pending.issue.stopgaps[0].status).toBe("pending");

    vi.mocked(checkout.pollSession).mockResolvedValue("paid");
    await fetch(`${base}/stopgap/${body.stopgap.id}?t=${issue.landlordToken}`);
    await fetch(`${base}/stopgap/${body.stopgap.id}?t=${issue.landlordToken}`);
    const saved = (await store.getIssue(issue.id))!;
    expect(saved.events.filter((e) => e.kind === "stopgap.paid")).toHaveLength(1);
    expect(checkout.pollSession).toHaveBeenCalledTimes(2); // a paid stopgap is not polled again
  });

  it("starting again while one is pending reuses the same checkout session", async () => {
    const { base, store, issue, checkout } = await start();
    const first = (await (await post(`${base}/stopgap?t=${issue.landlordToken}`)).json()) as StopgapStartResponse;
    const again = (await (await post(`${base}/stopgap?t=${issue.landlordToken}`)).json()) as StopgapStartResponse;
    expect(again.stopgap.id).toBe(first.stopgap.id);
    expect(vi.mocked(checkout.createStopgapSession).mock.calls[1]).toEqual(["space_heater", issue.id, first.stopgap.id]);
    expect((await store.getIssue(issue.id))!.stopgaps).toHaveLength(1);
  });

  it("refuses the resident and the pro, unknown items and closed repairs", async () => {
    const { base, issue, checkout } = await start();
    expect((await post(`${base}/stopgap`)).status).toBe(403);
    expect((await post(`${base}/stopgap?t=${issue.proToken}`)).status).toBe(403);
    expect((await post(`${base}/stopgap?t=${issue.landlordToken}`, { item: "flowers" })).status).toBe(400);
    expect(checkout.createStopgapSession).not.toHaveBeenCalled();

    const closed = await start({ status: "confirmed" });
    expect((await post(`${closed.base}/stopgap?t=${closed.issue.landlordToken}`)).status).toBe(409);
  });

  it("never sends a link token or the hosted URL to the record", async () => {
    const { base, store, issue } = await start();
    const text = await (await post(`${base}/stopgap?t=${issue.landlordToken}`)).text();
    expect(text).not.toContain(issue.landlordToken);
    expect(text).not.toContain(issue.proToken);
    expect(JSON.stringify(await store.getIssue(issue.id))).not.toContain("launchCode");
  });
});

describe("simulated payment", () => {
  it("only the landlord can mark it received; it is labeled simulated and never changes status", async () => {
    const { base, store, issue } = await start();
    const body = (await (await post(`${base}/stopgap?t=${issue.landlordToken}`)).json()) as StopgapStartResponse;
    const url = `${base}/stopgap/${body.stopgap.id}/simulate`;

    expect((await post(url, {})).status).toBe(403);
    const ok = (await (await post(`${url}?t=${issue.landlordToken}`, {})).json()) as IssueResponse;
    expect(ok.issue.stopgaps[0]).toMatchObject({ status: "paid", simulated: true });
    expect(ok.issue.status).toBe("claimed");

    await post(`${url}?t=${issue.landlordToken}`, {});
    const saved = (await store.getIssue(issue.id))!;
    const paid = saved.events.filter((e) => e.kind === "stopgap.paid");
    expect(paid).toHaveLength(1);
    expect(paid[0].text).toContain("simulated");
    expect(paid[0].params).toMatchObject({ item: "space_heater", simulated: true });
  });
});

describe("GET /api/stopgap/mode", () => {
  it("says mock when the checkout has no mode (no secret)", async () => {
    const { base } = await start();
    const res = await fetch(base.replace(/\/issues\/.*$/, "/stopgap/mode"));
    expect(await res.json()).toEqual({ mode: "mock" });
  });
});
