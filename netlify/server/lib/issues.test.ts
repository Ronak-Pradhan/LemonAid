import { beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { createIssueService } from "./issuesService.ts";
import { issueLinks } from "./issues.ts";
import { hpdClassFor } from "./clock.ts";
import { createStore, memoryBackend, type Store } from "./store.ts";
import type { CreateIssueRequest, PrecheckResult, RepairIssue } from "../../../shared/contract.ts";

const request: CreateIssueRequest = {
  address: "123 Demo St, Manhattan, NY",
  unit: "4B",
  lang: "es",
  detected: [
    {
      category: "mold_leak",
      label: "Fuga en el techo",
      label_en: "Ceiling leak",
      severity: "high",
      evidence: "Mancha de agua",
      confidence: 0.9,
    },
  ],
  beforePhotoUrl: "/api/photos/before-key",
};

const pass: PrecheckResult = { sameSpot: true, problemGone: true, pass: true, reasons: [] };

let store: Store;
let publish: Mock<(issue: RepairIssue) => void>;
let now: Date;

function service() {
  return createIssueService({
    getStore: async () => store,
    hub: { publish },
    now: () => now,
    coldNightSince: async () => false,
    precheck: async () => pass,
  });
}

beforeEach(async () => {
  store = createStore(memoryBackend());
  await store.backend.setBytes("photos/before-key", new Uint8Array([9, 9, 9]), "image/jpeg");
  publish = vi.fn<(issue: RepairIssue) => void>();
  now = new Date("2026-12-12T15:00:00.000Z");
});

async function created() {
  const svc = service();
  const res = await svc.create(request);
  const saved = (await store.getIssue(res.issue.id))!;
  return { svc, res, saved };
}

describe("repair record", () => {
  it("creates an issue with unguessable links and a default HPD class", async () => {
    const { res, saved } = await created();
    expect(saved.id).toMatch(/^[A-Za-z0-9_-]{16,}$/);
    expect(saved.landlordToken).toMatch(/^[A-Za-z0-9_-]{32,}$/);
    expect(saved).not.toHaveProperty("proToken");
    expect(res.tenantUrl).toBe(`/issue/${saved.id}`);
    expect(res.landlordUrl).toBe(`/l/${saved.id}?t=${saved.landlordToken}`);
    expect(Object.keys(res).sort()).toEqual(["issue", "landlordUrl", "tenantUrl"]);
    expect(saved).toMatchObject({ category: "mold_leak", hpdClass: "B", status: "open", attempts: [], stopgaps: [] });
    expect(hpdClassFor("heat_hot_water", "medium")).toBe("C");
    expect(hpdClassFor("other", "medium")).toBe("A");
  });

  it("claim requires landlordToken", async () => {
    const { svc, saved } = await created();
    await expect(svc.claim(saved.id)).rejects.toMatchObject({ status: 403 });
    await expect(svc.claim(saved.id, "guess")).rejects.toMatchObject({ status: 403 });
    expect((await store.getIssue(saved.id))!.status).toBe("open");

    const res = await svc.claim(saved.id, saved.landlordToken);
    expect(res.role).toBe("landlord");
    expect(res.issue.status).toBe("claimed");
    expect(res.issue.claimedAt).toBe(now.toISOString());
    expect(res.issue.attempts).toEqual([{ n: 1, startedAt: now.toISOString() }]);
  });

  it("every mutation appends one event and publishes", async () => {
    const { svc, saved } = await created();
    const steps: [string, () => Promise<unknown>][] = [
      ["notice", () => svc.notice(saved.id)],
      ["claim", () => svc.claim(saved.id, saved.landlordToken)],
      [
        "after-photo",
        () =>
          svc.afterPhoto(saved.id, saved.landlordToken, {
            bytes: new Uint8Array([1, 2, 3]),
            contentType: "image/jpeg",
          }),
      ],
      ["still-leaking", () => svc.stillLeaking(saved.id)],
      [
        "after-photo again",
        () =>
          svc.afterPhoto(saved.id, saved.landlordToken, {
            bytes: new Uint8Array([4, 5, 6]),
            contentType: "image/jpeg",
          }),
      ],
      ["confirm", () => svc.confirm(saved.id)],
    ];
    let events = (await store.getIssue(saved.id))!.events.length;
    expect(events).toBe(1); // "created"
    expect(publish).toHaveBeenCalledTimes(1);

    for (const [name, run] of steps) {
      publish.mockClear();
      await run();
      const after = (await store.getIssue(saved.id))!;
      expect(after.events.length, name).toBe(events + 1);
      expect(publish, name).toHaveBeenCalledTimes(1);
      expect(publish.mock.calls[0][0].events.length, name).toBe(events + 1);
      events = after.events.length;
    }
    const final = (await store.getIssue(saved.id))!;
    expect(final.status).toBe("confirmed");
    expect(final.noticeSentAt).toBe(now.toISOString());
    expect(final.attempts.map((a) => a.outcome)).toEqual(["still_leaking", "confirmed"]);
    expect(final.events.map((e) => e.text).join(" ")).not.toContain("—");
  });

  it("repeating notice or claim changes nothing and publishes nothing", async () => {
    const { svc, saved } = await created();
    await svc.notice(saved.id);
    now = new Date("2026-12-12T16:00:00.000Z");
    publish.mockClear();
    const again = await svc.notice(saved.id);
    expect(again.issue.noticeSentAt).toBe("2026-12-12T15:00:00.000Z");
    await svc.claim(saved.id, saved.landlordToken);
    publish.mockClear();
    await svc.claim(saved.id, saved.landlordToken);
    expect(publish).not.toHaveBeenCalled();
    expect((await store.getIssue(saved.id))!.events).toHaveLength(3);
  });

  it("get resolves the 72-hour window when someone opens the page later, and saves it", async () => {
    const { svc, saved } = await created();
    await svc.claim(saved.id, saved.landlordToken);
    await svc.afterPhoto(saved.id, saved.landlordToken, {
      bytes: new Uint8Array([1]),
      contentType: "image/jpeg",
    });
    now = new Date(now.getTime() + 73 * 3600 * 1000);
    publish.mockClear();
    const res = await svc.get(saved.id);
    expect(res.role).toBe("tenant");
    expect(res.issue.status).toBe("not_disputed");
    expect((await store.getIssue(saved.id))!.status).toBe("not_disputed");
    expect(publish).toHaveBeenCalledTimes(1);
    await expect(svc.stillLeaking(saved.id)).rejects.toMatchObject({ status: 409 });
  });

  it("tokens never appear in responses", async () => {
    const { svc, res, saved } = await created();
    const secrets = [saved.landlordToken];
    const responses: unknown[] = [
      res.issue,
      await svc.get(saved.id),
      await svc.get(saved.id, saved.landlordToken),
      await svc.notice(saved.id),
      await svc.claim(saved.id, saved.landlordToken),
      await svc.afterPhoto(saved.id, saved.landlordToken, {
        bytes: new Uint8Array([7]),
        contentType: "image/jpeg",
      }),
      await svc.stillLeaking(saved.id),
    ];
    for (const r of responses) {
      const text = JSON.stringify(r);
      for (const s of secrets) expect(text).not.toContain(s);
      expect(text).not.toContain("landlordToken");
      expect(text).not.toContain("proToken");
    }
    // The only place a token leaves the server is the share link made for it.
    expect(issueLinks(saved).landlordUrl).toContain(saved.landlordToken);
    expect(JSON.stringify({ ...res, landlordUrl: "" })).not.toContain(saved.landlordToken);
  });

  it("only the landlord's link can send the after-photo; the resident's cannot", async () => {
    const { svc, saved } = await created();
    await svc.claim(saved.id, saved.landlordToken);
    const photo = { bytes: new Uint8Array([5, 5]), contentType: "image/jpeg" };
    await expect(svc.afterPhoto(saved.id, undefined, photo)).rejects.toMatchObject({ status: 403 });
    await expect(svc.afterPhoto(saved.id, "guess", photo)).rejects.toMatchObject({ status: 403 });
    expect((await store.getIssue(saved.id))!.attempts[0].afterPhotoUrl).toBeUndefined();

    const res = await svc.afterPhoto(saved.id, saved.landlordToken, photo);
    expect(res.role).toBe("landlord");
    expect(res.issue.status).toBe("fixed_pending");
    expect(res.issue.events.at(-1)).toMatchObject({ actor: "landlord", kind: "attempt.after_photo" });
    expect(res.issue.events.at(-1)!.text).toMatch(/^Landlord sent the after-photo for attempt 1\. It passed/);
  });

  it("an old record's pro link no longer works, and its token never leaves the server", async () => {
    const { svc, saved } = await created();
    const legacy = { ...saved, proToken: "old-pro-token-123456789012345678" } as RepairIssue;
    await store.putIssue(legacy);
    await expect(svc.get(saved.id, "old-pro-token-123456789012345678")).rejects.toMatchObject({ status: 403 });
    await svc.claim(saved.id, saved.landlordToken);
    await expect(
      svc.afterPhoto(saved.id, "old-pro-token-123456789012345678", { bytes: new Uint8Array([1]), contentType: "image/jpeg" }),
    ).rejects.toMatchObject({ status: 403 });
    for (const r of [await svc.get(saved.id), await svc.get(saved.id, saved.landlordToken)]) {
      expect(JSON.stringify(r)).not.toContain("old-pro-token");
      expect(r.issue).not.toHaveProperty("proToken");
    }
  });

  it("rejects a bad create request with a plain message", async () => {
    await expect(service().create({ ...request, address: " " })).rejects.toMatchObject({ status: 400 });
    await expect(service().create({ ...request, beforePhotoUrl: undefined })).rejects.toMatchObject({ status: 400 });
  });

  it("unknown issue is a 404", async () => {
    await expect(service().get("nope")).rejects.toMatchObject({ status: 404 });
  });
});
