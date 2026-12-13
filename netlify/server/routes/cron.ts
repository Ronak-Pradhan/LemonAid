import { timingSafeEqual } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Router } from "express";
import { resolveStatus } from "../lib/clock.ts";
import { hub } from "../lib/realtime.ts";
import { getStore } from "../lib/store.ts";
import { coldNightSince } from "../lib/weather.ts";

const defaults = { getStore, publish: hub.publish, resolveStatus, coldNightSince };

async function runTick(deps: typeof defaults) {
  const store = await deps.getStore();
  const issues = await store.listActiveIssues();
  const now = new Date();
  let changed = 0;
  let failed = 0;
  for (const issue of issues) {
    try {
      const resolved = await deps.resolveStatus(issue, now, deps.coldNightSince);
      if (resolved.status === issue.status) continue;
      // A resident may have confirmed or disputed while the weather request was pending.
      if (!isDeepStrictEqual(await store.getIssue(issue.id), issue)) continue;
      await store.putIssue(resolved);
      changed++;
      deps.publish(resolved);
    } catch {
      failed++;
    }
  }
  return { scanned: issues.length, changed, failed };
}

export function createCronRouter(overrides: Partial<typeof defaults> = {}) {
  const deps = { ...defaults, ...overrides };
  const router = Router();
  let running: ReturnType<typeof runTick> | undefined;
  router.post("/cron/tick", async (req, res) => {
    const secret = process.env.CRON_SECRET;
    if (!secret) {
      res.status(503).json({ error: "The scheduled tick is not configured." });
      return;
    }
    const expected = Buffer.from(`Bearer ${secret}`);
    const provided = Buffer.from(req.get("authorization") ?? "");
    if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
      res.status(401).json({ error: "Unauthorized." });
      return;
    }
    running ??= runTick(deps).finally(() => { running = undefined; });
    const result = await running;
    res.status(result.failed ? 503 : 200).json(result);
  });
  return router;
}

export const router = createCronRouter();
