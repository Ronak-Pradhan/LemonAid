import { randomUUID } from "node:crypto";
import { mkdir, readFile, readdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { RepairIssue } from "../../../shared/contract.ts";

/** Where bytes and JSON live. Blobs in the cloud, files locally, memory in tests. */
export interface Backend {
  getJSON<T>(key: string): Promise<T | null>;
  setJSON(key: string, value: unknown): Promise<void>;
  listKeys(prefix: string): Promise<string[]>;
  getBytes(key: string): Promise<{ bytes: Uint8Array; contentType: string } | null>;
  setBytes(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
}

export function memoryBackend(): Backend {
  const json = new Map<string, string>();
  const bin = new Map<string, { bytes: Uint8Array; contentType: string }>();
  return {
    async getJSON(key) {
      const v = json.get(key);
      return v === undefined ? null : JSON.parse(v);
    },
    async setJSON(key, value) {
      json.set(key, JSON.stringify(value));
    },
    async listKeys(prefix) {
      return [...json.keys(), ...bin.keys()].filter((k) => k.startsWith(prefix));
    },
    async getBytes(key) {
      return bin.get(key) ?? null;
    },
    async setBytes(key, bytes, contentType) {
      bin.set(key, { bytes, contentType });
    },
  };
}

const RETRY_CODES = new Set(["EPERM", "EBUSY", "EACCES"]);

/**
 * rename() that rides out Windows briefly locking the target (a reader, the
 * indexer or antivirus has it open): EPERM/EBUSY/EACCES are retried with a
 * short backoff, like graceful-fs. Without it, saves failed with a 500 about
 * one time in three on Windows dev machines.
 */
export async function renameWithRetry(
  from: string,
  to: string,
  doRename: (a: string, b: string) => Promise<void> = rename,
  baseDelayMs = 10,
  tries = 8,
): Promise<void> {
  for (let i = 1; ; i++) {
    try {
      return await doRename(from, to);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code ?? "";
      if (i >= tries || !RETRY_CODES.has(code)) throw err;
      await new Promise((r) => setTimeout(r, baseDelayMs * i));
    }
  }
}

/** One file per key under `dir` (local dev; survives restarts). */
export function fileBackend(dir: string): Backend {
  const file = (key: string) => path.join(dir, encodeURIComponent(key));
  async function atomicWrite(target: string, data: string | Uint8Array) {
    await mkdir(dir, { recursive: true });
    const tmp = `${target}.${randomUUID()}.tmp`;
    await writeFile(tmp, data);
    await renameWithRetry(tmp, target);
  }
  async function readOrNull(target: string): Promise<Buffer | null> {
    try {
      return await readFile(target);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw err;
    }
  }
  return {
    async getJSON(key) {
      const buf = await readOrNull(file(key));
      return buf ? JSON.parse(buf.toString("utf8")) : null;
    },
    async setJSON(key, value) {
      await atomicWrite(file(key), JSON.stringify(value));
    },
    async listKeys(prefix) {
      let names: string[] = [];
      try {
        names = await readdir(dir);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
      }
      return names
        .filter((n) => !n.endsWith(".tmp") && !n.endsWith(".meta"))
        .map(decodeURIComponent)
        .filter((k) => k.startsWith(prefix));
    },
    async getBytes(key) {
      const bytes = await readOrNull(file(key));
      const meta = await readOrNull(`${file(key)}.meta`);
      if (!bytes) return null;
      return { bytes: new Uint8Array(bytes), contentType: meta?.toString("utf8") ?? "application/octet-stream" };
    },
    async setBytes(key, bytes, contentType) {
      await atomicWrite(`${file(key)}.meta`, contentType);
      await atomicWrite(file(key), bytes);
    },
  };
}

/** Netlify Blobs (cloud and `netlify dev`). Throws if no Blobs context exists. */
export async function blobsBackend(): Promise<Backend> {
  const { getStore } = await import("@netlify/blobs");
  const store = getStore({ name: "lemonaid", consistency: "strong" });
  return {
    async getJSON(key) {
      return (await store.get(key, { type: "json" })) ?? null;
    },
    async setJSON(key, value) {
      await store.setJSON(key, value);
    },
    async listKeys(prefix) {
      const { blobs } = await store.list({ prefix });
      return blobs.map((b) => b.key);
    },
    async getBytes(key) {
      const got = await store.getWithMetadata(key, { type: "arrayBuffer" });
      if (!got) return null;
      return {
        bytes: new Uint8Array(got.data),
        contentType: String(got.metadata.contentType ?? "application/octet-stream"),
      };
    },
    async setBytes(key, bytes, contentType) {
      await store.set(key, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer, {
        metadata: { contentType },
      });
    },
  };
}

const CLOSED: RepairIssue["status"][] = ["confirmed", "not_disputed"];

export function createStore(backend: Backend) {
  return {
    async getIssue(id: string): Promise<RepairIssue | null> {
      return backend.getJSON<RepairIssue>(`issues/${id}`);
    },
    async putIssue(issue: RepairIssue): Promise<void> {
      await backend.setJSON(`issues/${issue.id}`, issue);
    },
    /** Issues the clock tick still has to look at. */
    async listActiveIssues(): Promise<RepairIssue[]> {
      const keys = await backend.listKeys("issues/");
      const all = await Promise.all(keys.map((k) => backend.getJSON<RepairIssue>(k)));
      return all.filter((i): i is RepairIssue => i !== null && !CLOSED.includes(i.status));
    },
    async putPhoto(bytes: Uint8Array, contentType: string): Promise<{ key: string; url: string }> {
      const key = randomUUID();
      await backend.setBytes(`photos/${key}`, bytes, contentType);
      return { key, url: `/api/photos/${key}` };
    },
    async getPhoto(key: string) {
      return backend.getBytes(`photos/${key}`);
    },
    backend,
  };
}

export type Store = ReturnType<typeof createStore>;

let shared: Promise<Store> | undefined;

/** The app's store: Blobs when a Blobs context exists, else files in .data/. */
export function getStore(): Promise<Store> {
  shared ??= (async () => {
    try {
      const backend = await blobsBackend();
      await backend.listKeys("probe/"); // fails fast without a Blobs context
      return createStore(backend);
    } catch {
      return createStore(fileBackend(path.resolve(process.cwd(), ".data")));
    }
  })();
  return shared;
}
