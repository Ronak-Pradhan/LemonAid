// Clock tick (T10). The scheduled function netlify/functions/tick.mts calls
// POST /api/cron/tick every 15 minutes so closed windows (72 hours, a cold night
// for heat) reach open screens even when nobody reloads. Reads already apply the
// same rule, so the tick only pushes what changed.
import { timingSafeEqual } from "node:crypto";
import { Router, type Request } from "express";
import type { IssueService } from "../lib/issuesService.ts";
import type { Store } from "../lib/store.ts";
import { getStore } from "../lib/store.ts";
import { issueService } from "./issues.ts";

export type TickSummary = { checked: number; changed: string[]; failed: string[]; at: string };

export type CronDeps = {
  getStore: () => Promise<Store>;
  service: Pick<IssueService, "refresh">;
  /** CRON_SECRET; read per request so tests and env changes apply. */
  secret: () => string | undefined;
};

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * With CRON_SECRET set: the Bearer token must match. Without it (local dev only):
 * a direct call from this machine, never one that came through a proxy.
 */
function authorized(req: Request, secret: string | undefined): boolean {
  if (secret) {
    const header = req.get("authorization") ?? "";
    return header.startsWith("Bearer ") && sameSecret(header.slice(7), secret);
  }
  const proxied = req.get("x-forwarded-for") || req.get("x-nf-client-connection-ip") || req.get("forwarded");
  return !proxied && LOOPBACK.has(req.socket.remoteAddress ?? "");
}

export function createCronRouter(deps: CronDeps): Router {
  const r = Router();
  r.post("/cron/tick", async (req, res, next) => {
    if (!authorized(req, deps.secret())) {
      res.status(401).json({ error: "Not allowed." });
      return;
    }
    try {
      const store = await deps.getStore();
      const active = await store.listActiveIssues();
      const changed: string[] = [];
      const failed: string[] = [];
      // One at a time: few open issues, and each refresh holds that issue's lock.
      for (const issue of active) {
        try {
          if (await deps.service.refresh(issue.id)) changed.push(issue.id);
        } catch (err) {
          console.error(`tick: could not refresh issue ${issue.id}`, err);
          failed.push(issue.id);
        }
      }
      const summary: TickSummary = { checked: active.length, changed, failed, at: new Date().toISOString() };
      res.json(summary);
    } catch (err) {
      next(err);
    }
  });
  return r;
}

export const router = createCronRouter({ getStore, service: issueService, secret: () => process.env.CRON_SECRET });
