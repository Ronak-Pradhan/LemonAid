// Proof of repair (F3): attempts, the 72-hour dispute window and the heat rule.
// Pure functions; the only outside input is the injected weather check.
import type { PrecheckResult, RepairIssue, Role, VerifiedResident } from "../../../shared/contract.ts";
import {
  ActionError,
  CLOSED_STATUSES,
  appendEvent,
  currentAttempt,
  requireRole,
  withCurrentAttempt,
} from "./issues.ts";
import { AI_UNAVAILABLE } from "./ai/precheck.ts";

/**
 * True if NYC had a night at or below 55F outside since `since` (ISO time).
 * Daanvir's coldNightSince (T10, lib/weather.ts) plugs in here.
 */
export type ColdNightSince = (since: string) => Promise<boolean>;

export const DISPUTE_WINDOW_HOURS = 72;
const DISPUTE_WINDOW_MS = DISPUTE_WINDOW_HOURS * 3600 * 1000;

const PARTY_NAME: Record<Role, string> = { tenant: "Resident", landlord: "Landlord", pro: "Pro" };

/**
 * Brings a stored issue up to date for `now`. A fix pending for 72 hours with no
 * dispute closes as "not disputed" (never "confirmed"). Heat and hot water also
 * need one cold night since the fix. Called on every read and by the tick, so the
 * status is right even though no timer runs. Returns the same object if nothing changed.
 */
export async function resolveStatus(
  issue: RepairIssue,
  now: Date,
  coldNightSince: ColdNightSince,
): Promise<RepairIssue> {
  if (issue.status !== "fixed_pending") return issue;
  const attempt = currentAttempt(issue);
  if (!attempt?.fixedAt || attempt.outcome) return issue;
  if (now.getTime() - Date.parse(attempt.fixedAt) < DISPUTE_WINDOW_MS) return issue;

  const heat = issue.category === "heat_hot_water";
  if (heat && !(await coldNightSince(attempt.fixedAt))) return issue;

  const closed = withCurrentAttempt({ ...issue, status: "not_disputed" }, { outcome: "not_disputed" });
  const text = heat
    ? `72 hours and at least one night at or below 55F passed with no dispute. Attempt ${attempt.n} closed as not disputed. The resident did not confirm it.`
    : `72 hours passed with no dispute. Attempt ${attempt.n} closed as not disputed. The resident did not confirm it.`;
  return appendEvent(closed, { actor: "system", kind: "attempt.not_disputed", text, params: { n: attempt.n, heat } }, now);
}

/** Throws unless `role` may upload an after-photo right now. Run before the pre-check. */
export function assertCanUploadAfterPhoto(issue: RepairIssue, role: Role): void {
  requireRole(role, ["landlord", "pro"], "Only the landlord or the pro can add the after-photo.");
  if (CLOSED_STATUSES.includes(issue.status)) throw new ActionError(409, "This repair is already closed.");
  const attempt = currentAttempt(issue);
  if (!attempt) throw new ActionError(409, "The landlord needs to claim this repair before adding an after-photo.");
  // Records an AI agent filed from text have no photo of the problem until the
  // resident adds one; the after-photo is checked against it, so it comes first.
  if (!issue.beforePhotoUrl) {
    throw new ActionError(409, "The resident has not added a photo of the problem yet. The after-photo is checked against it, so ask them to add it from their link.");
  }
  if (attempt.fixedAt || attempt.outcome) {
    throw new ActionError(409, "This attempt is already marked fixed. The resident has 72 hours to respond.");
  }
}

/**
 * Records an after-photo and its pre-check on the current attempt. A pass marks
 * the attempt fixed and starts the resident's 72 hours; a fail keeps the status
 * and keeps the reasons so the pro can retake the photo.
 */
export function recordAfterPhoto(
  issue: RepairIssue,
  role: Role,
  input: { photoUrl: string; precheck: PrecheckResult },
  now: Date,
): RepairIssue {
  assertCanUploadAfterPhoto(issue, role);
  const n = currentAttempt(issue)!.n;
  const who = PARTY_NAME[role];
  const p = input.precheck;
  const isEstimated = p.reasons.includes(AI_UNAVAILABLE);
  const estimated = isEstimated ? " (estimated: the AI check was unavailable)" : "";
  if (p.pass) {
    const fixed = withCurrentAttempt(
      { ...issue, status: "fixed_pending" },
      { afterPhotoUrl: input.photoUrl, precheck: input.precheck, fixedAt: now.toISOString() },
    );
    return appendEvent(
      fixed,
      {
        actor: role,
        kind: "attempt.after_photo",
        text: `${who} added an after-photo for attempt ${n}. It passed the photo check${estimated}. Fixed, pending the resident: they have 72 hours to say it is still broken.`,
        params: { n, pass: true, estimated: isEstimated },
      },
      now,
    );
  }
  const rejected = withCurrentAttempt(issue, { afterPhotoUrl: input.photoUrl, precheck: p });
  const failedChecks: [failed: boolean, check: string, text: string][] = [
    [!p.sameSpot, "sameSpot", "it does not show the same spot as the before photo"],
    [!p.problemGone, "problemGone", "the problem still looks visible"],
    [p.reused, "notReused", "this photo was used before"],
    [!p.fresh, "fresh", "it was not taken in the last 10 minutes"],
  ];
  const failed = failedChecks.filter(([f]) => f);
  const why = failed.map(([, , text]) => text);
  return appendEvent(
    rejected,
    {
      actor: role,
      kind: "attempt.after_photo",
      text: `${who} added an after-photo for attempt ${n}. It did not pass the photo check${estimated}: ${why.join("; ") || "see the reasons"}.`,
      params: { n, pass: false, estimated: isEstimated, failed: failed.map(([, check]) => check).join(",") },
    },
    now,
  );
}

function assertFixPending(issue: RepairIssue): void {
  if (issue.status !== "fixed_pending" || !currentAttempt(issue)?.fixedAt) {
    throw new ActionError(409, "There is no repair waiting for your answer right now.");
  }
}

/** Resident says it is still broken: closes this attempt and opens the next one. */
export function markStillLeaking(issue: RepairIssue, role: Role, now: Date): RepairIssue {
  requireRole(role, ["tenant"], "Only the resident can say the repair did not work.");
  assertFixPending(issue);
  const n = currentAttempt(issue)!.n;
  const disputed = withCurrentAttempt(issue, { outcome: "still_leaking" });
  const next: RepairIssue = {
    ...disputed,
    status: "claimed",
    attempts: [...disputed.attempts, { n: n + 1, startedAt: now.toISOString() }],
  };
  return appendEvent(
    next,
    {
      actor: "tenant",
      kind: "attempt.still_leaking",
      text: `Resident says the problem is still there after attempt ${n}. Attempt ${n + 1} started.`,
      params: { n, next: n + 1 },
    },
    now,
  );
}

/** Resident confirms the fix (any time before the window closes). */
export function confirmFix(
  issue: RepairIssue,
  role: Role,
  now: Date,
  verifiedResident?: VerifiedResident | null,
): RepairIssue {
  requireRole(role, ["tenant"], "Only the resident can confirm the repair.");
  assertFixPending(issue);
  const n = currentAttempt(issue)!.n;
  const confirmed = withCurrentAttempt(
    { ...issue, status: "confirmed", ...(verifiedResident ? { verifiedResident } : {}) },
    { outcome: "confirmed" },
  );
  const text = verifiedResident
    ? `Confirmed by the verified resident of Apt ${verifiedResident.unit} (Bilt lease). Attempt ${n} fixed.`
    : `Confirmed by the resident. Attempt ${n} fixed.`;
  const params: Record<string, string | number | boolean> = verifiedResident ? { n, unit: verifiedResident.unit, verified: true } : { n };
  return appendEvent(confirmed, { actor: "tenant", kind: "attempt.confirmed", text, params }, now);
}
