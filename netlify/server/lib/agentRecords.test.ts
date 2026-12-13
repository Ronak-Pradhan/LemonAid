// Records an AI agent filed through MCP (Bilt P6): the one-time landlord link
// handoff on the tenant page and the photo of the problem added later.
import { describe, expect, it, vi } from "vitest";
import type { PrecheckResult } from "../../../shared/contract.ts";
import { createIssueService } from "./issuesService.ts";
import { createStore, memoryBackend } from "./store.ts";

const PASS: PrecheckResult = { sameSpot: true, problemGone: true, reused: false, fresh: true, pass: true, reasons: [] };

async function setup() {
  const store = createStore(memoryBackend());
  const service = createIssueService({ getStore: async () => store, hub: { publish: vi.fn() }, coldNightSince: async () => true, precheck: async () => PASS });
  const { issue } = await service.createRecord(
    { address: "123 Demo St, Brooklyn, NY 11201", unit: "4B", lang: "en", detected: [], beforePhotoUrl: "" },
    { via: "mcp" },
  );
  const raw = (await store.getIssue(issue.id))!;
  return { store, service, id: issue.id, raw };
}

describe("agent-filed records", () => {
  it("hands the landlord link to the resident's page once, never to the landlord or pro link", async () => {
    const { service, id, raw } = await setup();
    await expect(service.landlordLinkOnce(id, raw.proToken)).rejects.toMatchObject({ status: 403 });
    const { landlordUrl } = await service.landlordLinkOnce(id);
    expect(landlordUrl).toBe(`/l/${id}?t=${raw.landlordToken}`);
    await expect(service.landlordLinkOnce(id)).rejects.toMatchObject({ status: 409 });
    expect((await service.get(id)).issue.landlordLinkPending).toBeUndefined();
  });

  it("web-created records never offer the handoff", async () => {
    const { service } = await setup();
    const { issue } = await service.createRecord({ address: "1 Main St, Bronx, NY", unit: "2", lang: "en", detected: [], beforePhotoUrl: "/api/photos/x" });
    await expect(service.landlordLinkOnce(issue.id)).rejects.toMatchObject({ status: 409 });
  });

  it("refuses the after-photo until the resident adds the photo of the problem, then accepts it", async () => {
    const { service, id, raw } = await setup();
    await service.claim(id, raw.landlordToken);
    const upload = () => service.afterPhoto(id, raw.landlordToken, { bytes: new Uint8Array([9]), contentType: "image/jpeg", capturedAt: new Date().toISOString() });
    await expect(upload()).rejects.toMatchObject({ status: 409 });

    await expect(service.beforePhoto(id, raw.landlordToken, { bytes: new Uint8Array([1]), contentType: "image/jpeg" })).rejects.toMatchObject({ status: 403 });
    const added = await service.beforePhoto(id, undefined, { bytes: new Uint8Array([1, 2]), contentType: "image/jpeg" });
    expect(added.issue.beforePhotoUrl).toMatch(/^\/api\/photos\//);
    expect(added.issue.events.at(-1)).toMatchObject({ kind: "before_photo.added", actor: "tenant" });
    await expect(service.beforePhoto(id, undefined, { bytes: new Uint8Array([3]), contentType: "image/jpeg" })).rejects.toMatchObject({ status: 409 });

    expect((await upload()).issue.status).toBe("fixed_pending");
  });
});
