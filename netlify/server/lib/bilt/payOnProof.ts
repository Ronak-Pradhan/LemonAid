// Bilt P4: pay on proof (prototype of Bilt Checkout's planned authorize-and-capture).
// The landlord's payment to their pro is held when they book, and released when the
// resident confirms or 72 hours pass undisputed. A dispute keeps it held for the
// next attempt; cancelling the booking voids it. No money moves.
//
// Decision 8: repair status never depends on payment. These functions only read the
// status the repair rules already decided and record what that means for the money;
// nothing here changes `status`, attempts or the clock.
import type { RepairIssue } from "../../../../shared/contract.ts";
import {
  PAY_HELD_EVENT,
  PAY_KEPT_EVENT,
  PAY_ON_PROOF_MAX_USD,
  PAY_RELEASED_EVENT,
  PAY_VOIDED_EVENT,
} from "../../../../shared/contract.ts";
import { ActionError, CLOSED_STATUSES, appendEvent } from "../issues.ts";

/** The quote the landlord typed, in dollars with at most two decimals. Throws a 400 with a plain message. */
export function parseHoldAmount(value: unknown): number {
  const n = typeof value === "string" ? Number(value.replace(/[$,\s]/g, "")) : Number(value);
  if (!Number.isFinite(n) || n <= 0) throw new ActionError(400, "Enter the pro's quote in dollars.");
  if (n > PAY_ON_PROOF_MAX_USD) throw new ActionError(400, `The prototype holds up to $${PAY_ON_PROOF_MAX_USD.toLocaleString("en-US")}.`);
  return Math.round(n * 100) / 100;
}

/** Holds the payment for the booked pro. One hold at a time: a held payment must be cancelled first. */
export function holdPayment(issue: RepairIssue, amountUsd: number, pro: string | undefined, now: Date): RepairIssue {
  if (issue.payOnProof?.state === "held") {
    throw new ActionError(409, "A payment is already held for this repair. Cancel that booking first.");
  }
  const held: RepairIssue = {
    ...issue,
    payOnProof: { amountUsd, state: "held", heldAt: now.toISOString(), ...(pro ? { pro } : {}) },
  };
  return appendEvent(
    held,
    {
      actor: "landlord",
      kind: PAY_HELD_EVENT,
      text: "Landlord is holding their pro's payment with Bilt until the resident confirms the fix (prototype, no money moves).",
    },
    now,
  );
}

/** Voids a held payment (the landlord cancelled the booking). Anything else is left as is. */
export function voidPayment(issue: RepairIssue, now: Date): RepairIssue {
  if (issue.payOnProof?.state !== "held") return issue;
  return appendEvent(
    { ...issue, payOnProof: { ...issue.payOnProof, state: "voided", voidedAt: now.toISOString() } },
    { actor: "system", kind: PAY_VOIDED_EVENT, text: "Bilt voided the held payment. No money moved." },
    now,
  );
}

/**
 * What the repair's latest change means for a held payment, given the record
 * before and after it. The resident confirming, or 72 hours passing undisputed,
 * releases it to the pro; "still broken" keeps it held for the next attempt.
 * Returns `after` unchanged when there is nothing to record.
 */
export function settlePayOnProof(before: RepairIssue, after: RepairIssue, now: Date): RepairIssue {
  if (after.payOnProof?.state !== "held") return after;

  if (CLOSED_STATUSES.includes(after.status)) {
    const confirmed = after.status === "confirmed";
    const lead = confirmed ? "The resident confirmed the fix." : "72 hours passed with no dispute.";
    return appendEvent(
      { ...after, payOnProof: { ...after.payOnProof, state: "released", releasedAt: now.toISOString() } },
      {
        actor: "system",
        kind: PAY_RELEASED_EVENT,
        text: `${lead} Bilt released the held payment to the landlord's pro (prototype, no money moved).`,
        params: { how: after.status },
      },
      now,
    );
  }

  const disputed = after.attempts.at(-2);
  if (after.attempts.length > before.attempts.length && disputed?.outcome === "still_leaking") {
    const n = after.attempts.length;
    return appendEvent(
      after,
      {
        actor: "system",
        kind: PAY_KEPT_EVENT,
        text: `The resident says it is still broken, so Bilt keeps the payment held for attempt ${n}.`,
        params: { n },
      },
      now,
    );
  }
  return after;
}
