// Demo safety net: every successful analysis is saved in the store (Blobs in the cloud, .data/
// locally), keyed by photo hash + language, and served from there if a later live call fails.
import { createHash } from "node:crypto";
import type { AnalyzeResponse } from "../../../../shared/contract.ts";
import type { Backend } from "../store.ts";

const PREFIX = "ai-cache/";

export function cacheKey(bytes: Uint8Array, lang: string): string {
  return `${createHash("sha256").update(bytes).digest("hex").slice(0, 16)}-${lang}`;
}

export function analysisCache(backend: Backend) {
  return {
    async get(key: string): Promise<AnalyzeResponse | null> {
      try {
        return await backend.getJSON<AnalyzeResponse>(PREFIX + key);
      } catch {
        return null;
      }
    },
    async set(key: string, value: AnalyzeResponse): Promise<void> {
      try {
        await backend.setJSON(PREFIX + key, value);
      } catch (err) {
        console.warn("[ai-cache] could not save:", String(err).slice(0, 160)); // best-effort
      }
    },
  };
}
