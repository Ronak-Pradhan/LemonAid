// Landlord-only actions on the repair record (T13). Every route needs the
// landlord link token (?t=); the resident and the pro get a 403.
import { Router, type Request, type RequestHandler, type Response } from "express";
import type { BookProRequest, ProLinkResponse, RepairIssue, Role } from "../../../shared/contract.ts";
import { BOOK_PRO_EVENT } from "../../../shared/contract.ts";
import { ActionError, CLOSED_STATUSES, appendEvent, currentAttempt, issueLinks, requireRole } from "../lib/issues.ts";
import type { IssueService } from "../lib/issuesService.ts";
import { issueService } from "./issues.ts";

const LANDLORD_ONLY = "Only the landlord's link can do this.";

function token(req: Request): string | undefined {
  return typeof req.query.t === "string" && req.query.t ? req.query.t : undefined;
}

function handle(fn: (req: Request, res: Response) => Promise<unknown>): RequestHandler {
  return async (req, res, next) => {
    try {
      res.json(await fn(req, res));
    } catch (err) {
      if (err instanceof ActionError) res.status(err.status).json({ error: err.message });
      else next(err);
    }
  };
}

function clean(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.replace(/\s+/g, " ").trim();
  return v ? v.slice(0, max) : undefined;
}

/**
 * Book a pro through Bilt (prototype): logs the booking on the record. It never
 * changes the repair status; only the after-photo and the resident do that.
 * Booking the same pro again in the same attempt is a no-op.
 */
export function bookPro(issue: RepairIssue, role: Role, body: unknown, now: Date): RepairIssue | null {
  requireRole(role, ["landlord"], LANDLORD_ONLY);
  if (CLOSED_STATUSES.includes(issue.status)) throw new ActionError(409, "This repair is already closed.");
  const pro = (body as BookProRequest | undefined)?.pro;
  const name = clean(pro?.name, 80);
  const license = clean(pro?.license, 40);
  const who = name ? `: ${name}${license ? `, license ${license}` : ""}` : "";
  const text = `Landlord booked a pro through Bilt (prototype)${who}.`;
  const since = currentAttempt(issue)?.startedAt ?? issue.createdAt;
  const repeat = issue.events.some((e) => e.kind === BOOK_PRO_EVENT && e.text === text && e.at >= since);
  if (repeat) return null;
  const params = { ...(name ? { name } : {}), ...(license ? { license } : {}) };
  return appendEvent(issue, { actor: "landlord", kind: BOOK_PRO_EVENT, text, params }, now);
}

export function createLandlordRouter(service: IssueService): Router {
  const r = Router();

  r.post(
    "/issues/:id/book-pro",
    handle((req) => service.update(String(req.params.id), token(req), (issue, role, now) => bookPro(issue, role, req.body, now))),
  );

  r.get(
    "/issues/:id/pro-link",
    handle(async (req): Promise<ProLinkResponse> => {
      const { issue, role } = await service.loadWithRole(String(req.params.id), token(req));
      requireRole(role, ["landlord"], LANDLORD_ONLY);
      return { proUrl: issueLinks(issue).proUrl };
    }),
  );

  return r;
}

export const router = createLandlordRouter(issueService);
