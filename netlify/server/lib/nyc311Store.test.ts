import { afterEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { blobsFilingBackend, createFilingStore, fileFilingBackend } from "./nyc311Store.ts";
import type { NYC311Filing } from "../../../shared/contract.ts";
const dirs: string[] = [];
afterEach(async () => { await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true }))); });
async function setup() {
  const dir = await mkdtemp(path.join(tmpdir(), "filing-")); dirs.push(dir);
  return { dir, store: createFilingStore(fileFilingBackend(dir)) };
}
const filing = (runId = "run-1"): NYC311Filing => ({ runId, state: "submitting", fingerprint: "a".repeat(64), startedAt: new Date().toISOString(), updatedAt: new Date().toISOString() });
describe("persistent filing ownership", () => {
  it("allows only one concurrent claim through independent backends", async () => {
    const { dir } = await setup();
    const results = await Promise.all(Array.from({ length: 12 }, (_, i) => createFilingStore(fileFilingBackend(dir)).claim("issue", filing(`run-${i}`))));
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await createFilingStore(fileFilingBackend(dir)).claim("issue", filing("restart"))).toBe(false);
  });
  it("protects submitted and unknown records across restarts", async () => {
    for (const state of ["submitted", "unknown"] as const) {
      const { dir, store } = await setup();
      await store.claim("issue", filing());
      await store.update("issue", "run-1", { ...filing(), state });
      expect(await createFilingStore(fileFilingBackend(dir)).claim("issue", filing("new"))).toBe(false);
    }
  });
  it("turns abandoned runs unknown and refuses another claim", async () => {
    const { dir, store } = await setup();
    const old = { ...filing(), startedAt: new Date(Date.now() - 600001).toISOString() };
    await store.claim("issue", old);
    const restarted = createFilingStore(fileFilingBackend(dir));
    expect((await restarted.read("issue"))?.state).toBe("unknown");
    expect(await restarted.claim("issue", filing("new"))).toBe(false);
    await expect(store.update("issue", "run-1", { ...old, state: "submitted" })).rejects.toThrow();
  });
  it("rejects stale owner writes and competing terminal updates", async () => {
    const { dir, store } = await setup();
    await store.claim("issue", filing());
    await expect(store.update("issue", "wrong", filing())).rejects.toThrow();
    const results = await Promise.allSettled([store, createFilingStore(fileFilingBackend(dir))].map(s => s.update("issue", "run-1", { ...filing(), state: "submitted" })));
    expect(results.filter(r => r.status === "fulfilled")).toHaveLength(1);
  });
  it("removes contact fields and replaces unsafe errors", async () => {
    const { dir, store } = await setup();
    await store.claim("issue", { ...filing(), email: "private@example.com", error: "private@example.com" } as NYC311Filing);
    const files = await readdir(dir);
    const bytes = await readFile(path.join(dir, files[0]), "utf8");
    expect(bytes).not.toContain("private");
    expect((await store.read("issue"))?.error).toBe("FILING_ERROR");
  });
  it("fails closed with a leftover crash lock", async () => {
    const { dir, store } = await setup();
    await store.claim("issue", filing());
    const file = (await readdir(dir))[0];
    await writeFile(path.join(dir, file + ".lock"), "");
    await expect(store.update("issue", "run-1", { ...filing(), state: "failed" })).rejects.toThrow();
  });
});

describe("Blobs conditional writes", () => {
  it("uses strong reads, onlyIfNew and onlyIfMatch", async () => {
    const getWithMetadata = vi.fn().mockResolvedValue({ data: filing(), etag: "etag-1" });
    const setJSON = vi.fn().mockResolvedValue({ modified: true });
    vi.doMock("@netlify/blobs", () => ({ getStore: () => ({ getWithMetadata, setJSON }) }));
    try {
      const backend = await blobsFilingBackend();
      expect((await backend.read("issue"))?.version).toBe("etag-1");
      expect(getWithMetadata).toHaveBeenCalledWith("issue", { type: "json", consistency: "strong" });
      expect(await backend.compareAndSet("issue", null, filing())).toBe(true);
      expect(setJSON.mock.calls[0][2]).toEqual({ onlyIfNew: true });
      expect(await backend.compareAndSet("issue", "etag-1", filing())).toBe(true);
      expect(setJSON.mock.calls[1][2]).toEqual({ onlyIfMatch: "etag-1" });
      setJSON.mockResolvedValueOnce({ modified: false });
      expect(await backend.compareAndSet("issue", "stale", filing())).toBe(false);
      setJSON.mockResolvedValueOnce(undefined);
      await expect(backend.compareAndSet("issue", null, filing())).rejects.toThrow("Atomic");
      getWithMetadata.mockResolvedValueOnce({ data: filing(), etag: "" });
      await expect(backend.read("issue")).rejects.toThrow("Atomic");
    } finally { vi.doUnmock("@netlify/blobs"); }
  });
});
