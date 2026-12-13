// Send a stopgap via Bilt Checkout (T14, P2). Landlord-token routes: start a
// real Bilt Checkout staging session for a space heater or a leak tray, then
// poll it. "Paid" is only ever recorded from the server's read of Bilt, and a
// stopgap never changes the repair status.
import { Router, type Request, type RequestHandler } from "express";
import type { IssueResponse, RepairIssue, Role, Stopgap, StopgapItem, StopgapModeResponse, StopgapStartResponse } from "../../../shared/contract.ts";
import { STOPGAP_PAID_EVENT, STOPGAP_SENT_EVENT } from "../../../shared/contract.ts";
import {
  STOPGAP_ITEMS,
  checkoutMode,
  createStopgapSession,
  pollSession,
  BiltCheckoutError,
  type StopgapSession,
} from "../lib/bilt/checkout.ts";
import { ActionError, CLOSED_STATUSES, appendEvent, randomId, requireRole } from "../lib/issues.ts";
import type { IssueService } from "../lib/issuesService.ts";
import { issueService } from "./issues.ts";

const LANDLORD_ONLY = "Only the landlord's link can send a stopgap.";

export type StopgapCheckout = {
  createStopgapSession: (item: StopgapItem, issueId: string, key?: string) => Promise<StopgapSession>;
  pollSession: (sessionId: string) => Promise<"pending" | "paid">;
  mode?: () => StopgapSession["mode"];
};

function token(req: Request): string | undefined {
  return typeof req.query.t === "string" && req.query.t ? req.query.t : undefined;
}

function handle(fn: (req: Request) => Promise<unknown>): RequestHandler {
  return async (req, res, next) => {
    try {
      res.json(await fn(req));
    } catch (err) {
      if (err instanceof ActionError) res.status(err.status).json({ error: err.message });
      else if (err instanceof BiltCheckoutError) {
        console.error(`[stopgap] ${err.message}`);
        res.status(502).json({ error: "Bilt Checkout is not answering right now. Try again in a moment." });
      } else next(err);
    }
  };
}

function parseItem(body: unknown): StopgapItem {
  const item = (body as { item?: unknown } | undefined)?.item;
  if (item === "space_heater" || item === "leak_tray") return item;
  throw new ActionError(400, "Choose a space heater or a leak tray.");
}

function assertCanSend(issue: RepairIssue, role: Role): void {
  requireRole(role, ["landlord"], LANDLORD_ONLY);
  if (CLOSED_STATUSES.includes(issue.status)) throw new ActionError(409, "This repair is already closed.");
}

/** Records a new pending stopgap (or points an existing one at its current session). Never touches status. */
export function recordStopgap(issue: RepairIssue, role: Role, stopgap: Stopgap, now: Date): RepairIssue {
  assertCanSend(issue, role);
  const existing = issue.stopgaps.find((s) => s.id === stopgap.id);
  if (existing) {
    if (existing.checkoutSessionId === stopgap.checkoutSessionId) return issue;
    return { ...issue, stopgaps: issue.stopgaps.map((s) => (s.id === stopgap.id ? { ...s, checkoutSessionId: stopgap.checkoutSessionId } : s)) };
  }
  return appendEvent(
    { ...issue, stopgaps: [...issue.stopgaps, stopgap] },
    {
      actor: "landlord",
      kind: STOPGAP_SENT_EVENT,
      text: `Landlord sent ${STOPGAP_ITEMS[stopgap.item].label} through Bilt Checkout. Waiting for the payment to clear.`,
      params: { item: stopgap.item },
    },
    now,
  );
}

/** Marks a stopgap paid, once. Only called after the server read Bilt's session. Never touches status. */
export function markStopgapPaid(issue: RepairIssue, stopgapId: string, now: Date, opts: { simulated?: boolean } = {}): RepairIssue | null {
  const stopgap = issue.stopgaps.find((s) => s.id === stopgapId);
  if (!stopgap || stopgap.status === "paid") return null;
  return appendEvent(
    {
      ...issue,
      stopgaps: issue.stopgaps.map((s) =>
        s.id === stopgapId ? { ...s, status: "paid" as const, ...(opts.simulated ? { simulated: true } : {}) } : s,
      ),
    },
    {
      actor: "system",
      kind: STOPGAP_PAID_EVENT,
      text: opts.simulated
        ? `Payment for ${STOPGAP_ITEMS[stopgap.item].label} marked received (simulated: Bilt's staging checkout doesn't complete test payments).`
        : `Payment confirmed by Bilt Checkout for ${STOPGAP_ITEMS[stopgap.item].label}.`,
      params: { item: stopgap.item, ...(opts.simulated ? { simulated: true } : {}) },
    },
    now,
  );
}

export function createStopgapRouter(service: IssueService, checkout: StopgapCheckout): Router {
  const r = Router();

  // Lets the landlord screen label the checkout honestly before anyone pays.
  r.get("/stopgap/mode", (_req, res) => {
    const body: StopgapModeResponse = { mode: checkout.mode?.() ?? "mock" };
    res.json(body);
  });

  r.post(
    "/issues/:id/stopgap",
    handle(async (req): Promise<StopgapStartResponse> => {
      const id = String(req.params.id);
      const t = token(req);
      const { issue, role } = await service.loadWithRole(id, t);
      assertCanSend(issue, role);
      const item = parseItem(req.body);

      // One open checkout per item: asking again reuses its session with a fresh launch code.
      const pending = issue.stopgaps.find((s) => s.item === item && s.status === "pending");
      const stopgapId = pending?.id ?? randomId(8);
      // The Bilt call can take seconds, so it runs outside the issue lock.
      const session = await checkout.createStopgapSession(item, id, stopgapId);
      const stopgap: Stopgap = {
        id: stopgapId,
        item,
        amountCents: STOPGAP_ITEMS[item].amountCents,
        checkoutSessionId: session.sessionId,
        status: "pending",
      };
      const res = await service.update(id, t, (current, r2, now) => recordStopgap(current, r2, pending ? { ...pending, checkoutSessionId: session.sessionId } : stopgap, now));
      const saved = res.issue.stopgaps.find((s) => s.id === stopgapId) ?? stopgap;
      return { ...res, stopgap: saved, hostedUrl: session.hostedUrl, mode: session.mode, expiresAt: session.expiresAt };
    }),
  );

  r.get(
    "/issues/:id/stopgap/:stopgapId",
    handle(async (req): Promise<IssueResponse> => {
      const id = String(req.params.id);
      const t = token(req);
      const stopgapId = String(req.params.stopgapId);
      const { issue, role } = await service.loadWithRole(id, t);
      requireRole(role, ["landlord"], LANDLORD_ONLY);
      const stopgap = issue.stopgaps.find((s) => s.id === stopgapId);
      if (!stopgap) throw new ActionError(404, "We couldn't find that stopgap on this repair.");
      if (stopgap.status === "paid") return service.get(id, t);
      const status = await checkout.pollSession(stopgap.checkoutSessionId);
      if (status !== "paid") return service.get(id, t);
      return service.update(id, t, (current, _role, now) => markStopgapPaid(current, stopgapId, now));
    }),
  );

  // Bilt's staging checkout never completes a test payment, so the landlord can
  // mark it received here. The record says it was simulated everywhere it shows.
  r.post(
    "/issues/:id/stopgap/:stopgapId/simulate",
    handle(async (req): Promise<IssueResponse> => {
      const id = String(req.params.id);
      const t = token(req);
      const stopgapId = String(req.params.stopgapId);
      const { issue, role } = await service.loadWithRole(id, t);
      requireRole(role, ["landlord"], LANDLORD_ONLY);
      const stopgap = issue.stopgaps.find((s) => s.id === stopgapId);
      if (!stopgap) throw new ActionError(404, "We couldn't find that stopgap on this repair.");
      if (stopgap.status === "paid") return service.get(id, t);
      return service.update(id, t, (current, _role, now) => markStopgapPaid(current, stopgapId, now, { simulated: true }));
    }),
  );

  return r;
}

export const router = createStopgapRouter(issueService, { createStopgapSession, pollSession, mode: checkoutMode });
