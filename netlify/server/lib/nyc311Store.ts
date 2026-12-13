import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, rename, unlink } from "node:fs/promises";
import path from "node:path";
import type { NYC311Filing } from "../../../shared/contract.ts";

export interface FilingBackend {
  read(key: string): Promise<{ filing: NYC311Filing; version: string } | null>;
  compareAndSet(key: string, version: string | null, filing: NYC311Filing): Promise<boolean>;
}
const STALE_MS = 10 * 60 * 1000;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");

// Reconstruct the record so accidental contact fields never reach persistence.
function clean(value: NYC311Filing): NYC311Filing {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(value.runId) || !/^[a-f0-9]{64}$/i.test(value.fingerprint)
    || !Number.isFinite(Date.parse(value.startedAt)) || !Number.isFinite(Date.parse(value.updatedAt))
    || !["ready", "submitting", "submitted", "failed", "unknown", "demo"].includes(value.state)) {
    throw new Error("Invalid filing record");
  }
  if (value.confirmationNumber && !/^[a-zA-Z0-9-]{1,64}$/.test(value.confirmationNumber)) throw new Error("Invalid confirmation");
  if (value.submittedAt && !Number.isFinite(Date.parse(value.submittedAt))) throw new Error("Invalid submission date");
  return {
    runId: value.runId, state: value.state, fingerprint: value.fingerprint,
    startedAt: value.startedAt, updatedAt: value.updatedAt,
    ...(value.confirmationNumber ? { confirmationNumber: value.confirmationNumber } : {}),
    ...(value.submittedAt ? { submittedAt: value.submittedAt } : {}),
    // Persist codes only. Browser/provider error messages can contain contact data.
    ...(value.error ? { error: /^[A-Z][A-Z0-9_]{0,63}$/.test(value.error) ? value.error : "FILING_ERROR" } : {}),
  };
}

export function createFilingStore(backend: FilingBackend, now = () => Date.now()) {
  const keyFor = (id: string) => `nyc311/${digest(id)}`;
  return {
    async read(id: string): Promise<NYC311Filing | null> {
      for (let attempt = 0; attempt < 8; attempt++) {
        const record = await backend.read(keyFor(id));
        if (!record) return null;
        const filing = clean(record.filing);
        if (filing.state !== "submitting" || now() - Date.parse(filing.startedAt) < STALE_MS) return filing;
        const unknown = { ...filing, state: "unknown" as const, updatedAt: new Date(now()).toISOString(), error: "ABANDONED_SUBMISSION" };
        if (await backend.compareAndSet(keyFor(id), record.version, unknown)) return unknown;
      }
      throw new Error("Filing contention");
    },
    async claim(id: string, filing: NYC311Filing): Promise<boolean> {
      const next = clean(filing);
      if (next.state !== "submitting" && next.state !== "demo") throw new Error("Invalid claim state");
      await this.read(id); // Persist abandoned runs as unknown before checking eligibility.
      const record = await backend.read(keyFor(id));
      if (record && !["ready", "failed", "demo"].includes(record.filing.state)) return false;
      return backend.compareAndSet(keyFor(id), record?.version ?? null, next);
    },
    async update(id: string, runId: string, filing: NYC311Filing): Promise<void> {
      const next = clean(filing);
      const record = await backend.read(keyFor(id));
      if (!record || record.filing.runId !== runId || next.runId !== runId
        || record.filing.fingerprint !== next.fingerprint
        || record.filing.state !== "submitting") throw new Error("Filing ownership conflict");
      if (!await backend.compareAndSet(keyFor(id), record.version, next)) throw new Error("Filing ownership conflict");
    },
  };
}

export function fileFilingBackend(dir: string): FilingBackend {
  const filename = (key: string) => path.join(dir, digest(key) + ".json");
  async function read(key: string) {
    try {
      const bytes = await readFile(filename(key), "utf8");
      return { filing: JSON.parse(bytes) as NYC311Filing, version: digest(bytes) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }
  return {
    read,
    async compareAndSet(key, version, filing) {
      await mkdir(dir, { recursive: true });
      const lockPath = filename(key) + ".lock";
      let lock;
      try { lock = await open(lockPath, "wx"); }
      catch (error) {
        if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
        throw error;
      }
      const temporary = filename(key) + `.${randomUUID()}.tmp`;
      try {
        const current = await read(key);
        if ((current?.version ?? null) !== version) return false;
        const output = await open(temporary, "wx", 0o600);
        try { await output.writeFile(JSON.stringify(clean(filing))); await output.sync(); }
        finally { await output.close(); }
        await rename(temporary, filename(key));
        return true;
      } finally {
        await unlink(temporary).catch(() => {});
        await lock.close();
        await unlink(lockPath);
      }
    },
  };
}

export async function blobsFilingBackend(): Promise<FilingBackend> {
  const { getStore } = await import("@netlify/blobs");
  const store = getStore({ name: "lemonaid-nyc311", consistency: "strong" });
  return {
    async read(key) {
      const result = await store.getWithMetadata(key, { type: "json", consistency: "strong" });
      if (!result) return null;
      if (!result.etag) throw new Error("Atomic filing storage unavailable");
      return { filing: clean(result.data as NYC311Filing), version: result.etag };
    },
    async compareAndSet(key, version, filing) {
      const result = await store.setJSON(key, clean(filing), version === null ? { onlyIfNew: true } : { onlyIfMatch: version });
      if (typeof result?.modified !== "boolean") throw new Error("Atomic filing storage unavailable");
      return result.modified;
    },
  };
}
let shared: Promise<ReturnType<typeof createFilingStore>> | undefined;
export function getFilingStore() {
  shared ??= (async () => {
    // A deployed service must never silently fall back to instance-local files.
    if (process.env.NETLIFY || process.env.NETLIFY_BLOBS_CONTEXT) return createFilingStore(await blobsFilingBackend());
    return createFilingStore(fileFilingBackend(path.resolve(".data", "nyc311")));
  })();
  return shared;
}
