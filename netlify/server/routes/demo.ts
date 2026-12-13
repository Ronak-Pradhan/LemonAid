// Demo reliability: POST /api/demo/backdate/:id  body { hours }  -> IssueResponse
// Moves a seeded demo record into the past (see lib/demo.ts). Exists only when
// DEMO_SECRET is set (404 otherwise, like any unknown route) and needs
// "Authorization: Bearer <DEMO_SECRET>". Never linked from the app.
import { timingSafeEqual } from "node:crypto";
import { Router, type Request } from "express";
import { MAX_BACKDATE_HOURS } from "../lib/demo.ts";
import { ActionError } from "../lib/issues.ts";
import type { IssueService } from "../lib/issuesService.ts";
import { issueService } from "./issues.ts";

export type DemoDeps = {
  service: Pick<IssueService, "backdate">;
  /** DEMO_SECRET; read per request so tests and env changes apply. */
  secret: () => string | undefined;
};

function sameSecret(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

function bearer(req: Request): string {
  const header = req.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice(7) : "";
}

export function createDemoRouter(deps: DemoDeps): Router {
  const r = Router();
  r.post("/demo/backdate/:id", async (req, res, next) => {
    const secret = deps.secret();
    if (!secret) {
      res.status(404).json({ error: "Not found." });
      return;
    }
    if (!sameSecret(bearer(req), secret)) {
      res.status(401).json({ error: "Not allowed." });
      return;
    }
    const hours = (req.body as { hours?: unknown } | undefined)?.hours;
    if (typeof hours !== "number" || !Number.isFinite(hours) || hours <= 0 || hours > MAX_BACKDATE_HOURS) {
      res.status(400).json({ error: `hours must be a number above 0 and at most ${MAX_BACKDATE_HOURS}.` });
      return;
    }
    try {
      res.json(await deps.service.backdate(String(req.params.id), hours));
    } catch (err) {
      if (err instanceof ActionError) res.status(err.status).json({ error: err.message });
      else next(err);
    }
  });
  return r;
}

export const router = createDemoRouter({ service: issueService, secret: () => process.env.DEMO_SECRET });
