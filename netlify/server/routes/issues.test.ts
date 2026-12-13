import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { createIssuesRouter } from "./issues.ts";
import { createIssueService } from "../lib/issuesService.ts";
import { createStore, memoryBackend } from "../lib/store.ts";
import type { CreateIssueResponse, IssueResponse } from "../../../shared/contract.ts";

let server: Server | undefined;
afterEach(() => new Promise<void>((done) => (server ? server.close(() => done()) : done())));

async function start() {
  const store = createStore(memoryBackend());
  await store.backend.setBytes("photos/b", new Uint8Array([1, 1, 1]), "image/jpeg");
  const publish = vi.fn();
  const service = createIssueService({
    getStore: async () => store,
    hub: { publish },
    coldNightSince: async () => false,
    precheck: async () => ({
      sameSpot: true,
      problemGone: true,
      pass: true,
      reasons: ["ok"],
    }),
  });
  const app = express();
  app.use(express.json());
  app.use("/api", createIssuesRouter(service));
  server = app.listen(0);
  await new Promise((r) => server!.once("listening", r));
  const base = `http://127.0.0.1:${(server!.address() as AddressInfo).port}/api`;
  return { base, store };
}

describe("issues routes", () => {
  it("keeps the resident's 311 practice run off the landlord link", async () => {
    const { base, store } = await start();
    const created = await fetch(`${base}/issues`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: "1 Demo St", unit: "2A", lang: "en", detected: [], beforePhotoUrl: "/api/photos/b" }),
    });
    const c = (await created.json()) as CreateIssueResponse;
    const saved = (await store.getIssue(c.issue.id))!;
    const step = { at: new Date().toISOString(), actor: "system" as const, kind: "string.step", text: "Filled in the building address.", params: { step: "address" } };
    await store.putIssue({ ...saved, escalation: { runId: "r1" }, events: [...saved.events, step] });

    const view = async (q: string) => ((await (await fetch(`${base}/issues/${c.issue.id}${q}`)).json()) as IssueResponse).issue;
    expect((await view("")).events.some((e) => e.kind === "string.step")).toBe(true);
    for (const link of [c.landlordUrl]) {
      const issue = await view(`?t=${link.split("?t=")[1]}`);
      expect(issue.events.some((e) => e.kind.startsWith("string."))).toBe(false);
      expect(issue.escalation).toBeUndefined();
    }
  });

  it("runs create, claim, after-photo over HTTP without leaking tokens", async () => {
    const { base, store } = await start();
    const created = await fetch(`${base}/issues`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ address: "1 Demo St", unit: "2A", lang: "en", detected: [], beforePhotoUrl: "/api/photos/b" }),
    });
    expect(created.status).toBe(201);
    const c = (await created.json()) as CreateIssueResponse;
    const saved = (await store.getIssue(c.issue.id))!;
    const landlord = c.landlordUrl.split("?t=")[1];

    const forbidden = await fetch(`${base}/issues/${c.issue.id}/claim`, { method: "POST" });
    expect(forbidden.status).toBe(403);
    expect(((await forbidden.json()) as { error: string }).error).toMatch(/landlord/);

    const claimed = await fetch(`${base}/issues/${c.issue.id}/claim?t=${landlord}`, { method: "POST" });
    expect(((await claimed.json()) as IssueResponse).issue.status).toBe("claimed");

    const form = new FormData();
    form.append("image", new Blob([new Uint8Array([0xff, 0xd8, 9])], { type: "image/jpeg" }), "after.jpg");
    // The resident's link cannot send the after-photo; the landlord's can (no capture time needed).
    const asTenant = await fetch(`${base}/issues/${c.issue.id}/after-photo`, { method: "POST", body: form });
    expect(asTenant.status).toBe(403);
    expect(((await asTenant.json()) as { error: string }).error).toMatch(/landlord/);
    const res = await fetch(`${base}/issues/${c.issue.id}/after-photo?t=${landlord}`, { method: "POST", body: form });
    const text = await res.text();
    expect(res.status).toBe(200);
    expect(text).not.toContain(saved.landlordToken);
    const body = JSON.parse(text) as IssueResponse;
    expect(body.role).toBe("landlord");
    expect(body.issue.status).toBe("fixed_pending");
    expect(body.issue.attempts[0].afterPhotoUrl).toMatch(/^\/api\/photos\//);

    const wrong = await fetch(`${base}/issues/${c.issue.id}?t=nope`);
    expect(wrong.status).toBe(403);
  });

  it("after-photo without a photo is a 400; without a capture time it is judged like any photo", async () => {
    const { base } = await start();
    const noPhoto = await fetch(`${base}/issues/x/after-photo?t=y`, { method: "POST", body: new FormData() });
    expect(noPhoto.status).toBe(400);
    const notImage = new FormData();
    notImage.append("image", new Blob(["hello"], { type: "text/plain" }), "a.txt");
    expect((await fetch(`${base}/issues/x/after-photo?t=y`, { method: "POST", body: notImage })).status).toBe(400);
    const form = new FormData();
    form.append("image", new Blob([new Uint8Array([1])], { type: "image/jpeg" }), "a.jpg");
    const noTime = await fetch(`${base}/issues/x/after-photo?t=y`, { method: "POST", body: form });
    expect(noTime.status).toBe(404); // reaches the record lookup: no capture time required any more
  });
});
