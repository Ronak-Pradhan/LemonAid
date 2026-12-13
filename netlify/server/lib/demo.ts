// Demo reliability: the seeded demo story (scripts/seed-demo.mjs) is created
// through the public API in about a minute, so every time on it reads "now".
// backdateIssue moves the whole record into the past so the clock, the meter
// and the timeline read like the days it would really take. Only reachable
// through POST /api/demo/backdate/:id, which exists only when DEMO_SECRET is set.
import type { RepairIssue } from "../../../shared/contract.ts";

/** Most a record can be moved back in one call: 60 days. */
export const MAX_BACKDATE_HOURS = 60 * 24;

const shift = (iso: string, ms: number) => new Date(Date.parse(iso) - ms).toISOString();
const shiftOpt = (iso: string | undefined, ms: number) => (iso === undefined ? undefined : shift(iso, ms));

/**
 * Every stored time on the record, `hours` earlier: createdAt, noticeSentAt,
 * claimedAt, each event, each attempt's startedAt and fixedAt, and the
 * pay-on-proof hold times (P4). Order is
 * kept because every time moves by the same amount. Photos keep no capture
 * time on the record (the after-photo's capturedAt is only used by the
 * pre-check), so there is nothing else to move. Marks the record demo: true.
 */
export function backdateIssue(issue: RepairIssue, hours: number): RepairIssue {
  const ms = Math.round(hours * 3600 * 1000);
  return {
    ...issue,
    createdAt: shift(issue.createdAt, ms),
    ...(issue.noticeSentAt !== undefined ? { noticeSentAt: shiftOpt(issue.noticeSentAt, ms) } : {}),
    ...(issue.claimedAt !== undefined ? { claimedAt: shiftOpt(issue.claimedAt, ms) } : {}),
    events: issue.events.map((e) => ({ ...e, at: shift(e.at, ms) })),
    attempts: issue.attempts.map((a) => ({
      ...a,
      startedAt: shift(a.startedAt, ms),
      ...(a.fixedAt !== undefined ? { fixedAt: shift(a.fixedAt, ms) } : {}),
    })),
    ...(issue.payOnProof
      ? {
          payOnProof: {
            ...issue.payOnProof,
            heldAt: shift(issue.payOnProof.heldAt, ms),
            ...(issue.payOnProof.releasedAt !== undefined ? { releasedAt: shift(issue.payOnProof.releasedAt, ms) } : {}),
            ...(issue.payOnProof.voidedAt !== undefined ? { voidedAt: shift(issue.payOnProof.voidedAt, ms) } : {}),
          },
        }
      : {}),
    demo: true,
  };
}
