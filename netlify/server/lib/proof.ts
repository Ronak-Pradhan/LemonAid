// Proof package (T17, F3 export): the repair record as an HPD-ready document.
// A pure function of (issue, now), so the single free package and a later bulk
// export (T16, gated by Whop) build exactly the same thing from stored records.
// Plain English on purpose: this is what goes to HPD, a court or a lawyer.
import type {
  Attempt,
  IssueEvent,
  ProofAttempt,
  ProofOutcome,
  ProofPackage,
  ProofTime,
  RepairIssue,
  Role,
  Stopgap,
} from "../../../shared/contract.ts";
import { CATEGORY_LABELS, MOCK_STOPGAP_SESSION_PREFIX, STOPGAP_PAID_EVENT, STOPGAP_SENT_EVENT, VIA_MCP } from "../../../shared/contract.ts";
import { AI_UNAVAILABLE } from "./ai/precheck.ts";
import { STOPGAP_ITEMS } from "./bilt/checkout.ts";
import { clockState, duration } from "./clock.ts";
import { isPracticeRun } from "./roleView.ts";

/** Anything the package is built from. Tokens are not part of it, so they cannot leak into it. */
export type ProofSource = Omit<RepairIssue, "landlordToken" | "proToken">;

export const CONFIRMED_LABEL = "Confirmed by the resident";
export const NOT_DISPUTED_LABEL = "Not disputed within 72 hours";
export const DISPUTED_LABEL = "Disputed by the resident";
export const WAITING_LABEL = "Waiting for the resident";

const NY = "America/New_York";
const ET_FORMAT = new Intl.DateTimeFormat("en-US", {
  timeZone: NY,
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});
const DISPUTE_MS = 72 * 3600_000;

/** "Dec 12, 2026, 10:05 AM ET": New York time, whatever the server's zone. */
export function formatEt(iso: string): string {
  // ICU puts a narrow no-break space before AM/PM; plain spaces print and copy cleanly.
  return `${ET_FORMAT.format(new Date(iso)).replace(/\s/g, " ")} ET`;
}

const time = (iso: string): ProofTime => ({ iso, et: formatEt(iso) });

const ACTOR: Record<Role | "system", string> = { tenant: "Resident", landlord: "Landlord", pro: "Pro", system: "LemonAid" };

const STOPGAP_ITEM: Record<Stopgap["item"], string> = { space_heater: "Space heater", leak_tray: "Leak tray" };

const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Events in [from, to): the attempt they belong to. */
function between(events: IssueEvent[], from: string, to?: string) {
  return events.filter((e) => e.at >= from && (!to || e.at < to));
}

function precheckOf(a: Attempt): ProofAttempt["precheck"] {
  const p = a.precheck;
  if (!p) return undefined;
  return {
    pass: p.pass,
    estimated: p.reasons.includes(AI_UNAVAILABLE),
    checks: [
      { label: "Same spot as the before photo", ok: p.sameSpot },
      { label: "Problem no longer visible", ok: p.problemGone },
      { label: "Not a reused photo", ok: !p.reused },
      { label: "Taken in the last 10 minutes", ok: p.fresh },
    ],
    reasons: p.reasons.filter((r) => r !== AI_UNAVAILABLE),
  };
}

function outcomeOf(issue: ProofSource, a: Attempt, events: IssueEvent[], nextStart?: string): ProofOutcome | undefined {
  // The outcome event lands at or after the fix and at most at the next attempt's start.
  const find = (kind: string) =>
    events.find((e) => e.kind === kind && e.at >= (a.fixedAt ?? a.startedAt) && (!nextStart || e.at <= nextStart));
  const heat = issue.category === "heat_hot_water";
  switch (a.outcome) {
    case "confirmed": {
      const e = find("attempt.confirmed");
      const how = issue.verifiedResident
        ? `The resident of Apt ${issue.verifiedResident.unit} tapped "Confirm fixed" in their LemonAid record, matched to their lease.`
        : `The resident tapped "Confirm fixed" in their LemonAid record.`;
      return { label: CONFIRMED_LABEL, how, at: e ? time(e.at) : undefined, tone: "ok" };
    }
    case "not_disputed": {
      const e = find("attempt.not_disputed");
      const how = heat
        ? "No answer from the resident in the 72 hours after the fix passed the photo check, and at least one night at or below 55F outside. The resident did not confirm it."
        : "No answer from the resident in the 72 hours after the fix passed the photo check. The resident did not confirm it.";
      return { label: NOT_DISPUTED_LABEL, how, at: e ? time(e.at) : undefined, tone: "neutral" };
    }
    case "still_leaking": {
      const e = find("attempt.still_leaking");
      return {
        label: DISPUTED_LABEL,
        how: `The resident said the problem was still there. Attempt ${a.n + 1} started.`,
        at: e ? time(e.at) : undefined,
        tone: "alert",
      };
    }
  }
  if (a.fixedAt) {
    return {
      label: WAITING_LABEL,
      how: `The fix passed the photo check. The resident can confirm it or say it is still broken until ${formatEt(new Date(Date.parse(a.fixedAt) + DISPUTE_MS).toISOString())}.`,
      tone: "wait",
    };
  }
  return undefined;
}

function attemptOf(issue: ProofSource, a: Attempt, next?: Attempt): ProofAttempt {
  const photos = between(issue.events, a.startedAt, next?.startedAt).filter((e) => e.kind === "attempt.after_photo");
  const shown = a.afterPhotoUrl ? photos.at(-1) : undefined;
  const outcome = outcomeOf(issue, a, issue.events, next?.startedAt);
  return {
    n: a.n,
    startedAt: time(a.startedAt),
    ...(a.afterPhotoUrl ? { afterPhotoUrl: a.afterPhotoUrl } : {}),
    ...(shown ? { photoBy: ACTOR[shown.actor], photoAt: time(shown.at) } : {}),
    ...(a.precheck ? { precheck: precheckOf(a) } : {}),
    rejected: (shown ? photos.slice(0, -1) : photos).map((e) => ({ at: time(e.at), text: e.text })),
    ...(a.fixedAt ? { fixedAt: time(a.fixedAt) } : {}),
    ...(outcome ? { outcome } : {}),
  };
}

/** Stopgaps with when they were sent and paid (T14 events, matched in order by item). */
function stopgapsOf(issue: ProofSource): ProofPackage["stopgaps"] {
  const used = new Set<IssueEvent>();
  const take = (kind: string, s: Stopgap) => {
    const label = STOPGAP_ITEMS[s.item]?.label ?? s.item;
    const e = issue.events.find((x) => x.kind === kind && !used.has(x) && x.text.includes(label));
    if (e) used.add(e);
    return e;
  };
  return issue.stopgaps.map((s) => {
    const sent = take(STOPGAP_SENT_EVENT, s);
    const paid = s.status === "paid" ? take(STOPGAP_PAID_EVENT, s) : undefined;
    const prototype = s.checkoutSessionId.startsWith(MOCK_STOPGAP_SESSION_PREFIX);
    return {
      item: STOPGAP_ITEM[s.item] ?? s.item,
      amount: usd(s.amountCents),
      status: s.status,
      via: prototype ? "Bilt Checkout (Prototype of a Bilt capability)" : "Bilt Checkout (staging)",
      ...(sent ? { sentAt: time(sent.at) } : {}),
      ...(paid ? { paidAt: time(paid.at) } : {}),
    };
  });
}

/** Who did it; an action an AI agent carried out through the MCP server says so (P6). */
function actorOf(e: IssueEvent): string {
  const who = ACTOR[e.actor] ?? e.actor;
  return e.params?.via === VIA_MCP ? `${who}, through an AI agent (MCP)` : who;
}

/** P4: one line about the held payment. No amount: the price is between the landlord and the pro. */
export function payOnProofLine(issue: Pick<ProofSource, "payOnProof">): string | undefined {
  const p = issue.payOnProof;
  if (!p) return undefined;
  const lead = "Pay on proof (Prototype of a Bilt capability, no money moved):";
  if (p.state === "released" && p.releasedAt) return `${lead} the landlord's payment to the pro was held from ${formatEt(p.heldAt)} and released on ${formatEt(p.releasedAt)}, after the repair closed.`;
  if (p.state === "voided") return `${lead} held from ${formatEt(p.heldAt)}, voided when the landlord cancelled the booking${p.voidedAt ? ` on ${formatEt(p.voidedAt)}` : ""}.`;
  return `${lead} the landlord's payment to the pro has been held since ${formatEt(p.heldAt)}, until the resident confirms the fix or 72 hours pass without a dispute.`;
}

/** The only trace of the resident's 311 practice run in a document either side can forward. */
const PREPARED_311 = "Resident prepared a 311 complaint";

/**
 * The record's events, without the 311 practice run: it is the resident's private
 * prep (issue #7). If the resident took it to Review (escalated), one line says so,
 * at the time it stopped, with no details.
 */
function timelineOf(issue: ProofSource): ProofPackage["timeline"] {
  const lines = issue.events.filter((e) => !isPracticeRun(e)).map((e) => ({ at: time(e.at), actor: actorOf(e), text: e.text }));
  if (issue.status !== "escalated" && issue.escalation?.stoppedAt !== "review") return lines;
  const run = issue.events.filter(isPracticeRun);
  const at = (run.findLast((e) => e.params?.step === "review") ?? run.at(-1))?.at;
  if (!at) return lines;
  return [...lines, { at: time(at), actor: ACTOR.tenant, text: PREPARED_311 }].sort((a, b) => a.at.iso.localeCompare(b.at.iso));
}

/** Where the record stands, in one line. Closed records reuse the closing attempt's outcome. */
function resultOf(issue: ProofSource, attempts: ProofAttempt[]): ProofOutcome {
  const last = attempts.at(-1);
  if ((issue.status === "confirmed" || issue.status === "not_disputed" || issue.status === "fixed_pending") && last?.outcome) {
    return last.outcome;
  }
  if (issue.status === "escalated") {
    return { label: PREPARED_311, how: "The repair is not confirmed.", tone: "alert" };
  }
  if (issue.status === "claimed") {
    const n = last?.n ?? 1;
    const rejected = last?.precheck && !last.precheck.pass;
    return {
      label: "Not fixed yet",
      how: rejected
        ? `The landlord claimed the repair. The after-photo for attempt ${n} did not pass the photo check.`
        : `The landlord claimed the repair. Attempt ${n} is open.`,
      tone: "alert",
    };
  }
  return {
    label: "Not fixed yet",
    how: issue.noticeSentAt ? "The landlord has not claimed the repair." : "The resident has not sent the repair letter yet.",
    tone: "alert",
  };
}

export function buildProofPackage(issue: ProofSource, now: Date): ProofPackage {
  // clockState reads no tokens; empty ones keep its RepairIssue signature.
  const clock = clockState({ ...issue, landlordToken: "", proToken: "" }, now);
  const english = issue.lang.startsWith("en");
  const attempts = issue.attempts.map((a, i) => attemptOf(issue, a, issue.attempts[i + 1]));
  const lastFix = issue.attempts.at(-1)?.fixedAt;
  const fixed = lastFix && (issue.status === "confirmed" || issue.status === "not_disputed" || issue.status === "fixed_pending");
  const generatedAt = time(now.toISOString());
  const vr = issue.verifiedResident;

  return {
    id: issue.id,
    title: "LemonAid repair proof",
    address: issue.address,
    unit: issue.unit,
    category: issue.category,
    categoryLabel: CATEGORY_LABELS[issue.category],
    hpdClass: clock.hpdClass,
    hpdClassLabel: `Class ${clock.hpdClass} if cited`,
    ifCitedText: clock.ifCitedText,
    problems: issue.detected.map((d) => {
      const evidence = d.evidence_en ?? (english ? d.evidence : undefined);
      return {
        label: d.label_en ?? (english ? d.label : CATEGORY_LABELS[d.category]),
        severity: d.severity,
        ...(evidence ? { evidence } : {}),
      };
    }),
    beforePhotoUrl: issue.beforePhotoUrl,
    reportedAt: time(issue.createdAt),
    ...(issue.noticeSentAt ? { noticeSentAt: time(issue.noticeSentAt) } : {}),
    ...(issue.claimedAt ? { claimedAt: time(issue.claimedAt) } : {}),
    ...(fixed && issue.noticeSentAt ? { noticeToFix: duration(Date.parse(lastFix) - Date.parse(issue.noticeSentAt)) } : {}),
    status: issue.status,
    result: resultOf(issue, attempts),
    ...(vr
      ? { verifiedResident: `Confirmed by the verified resident of Apt ${vr.unit} (Bilt lease). Prototype of a Bilt capability: stand-in lease data.` }
      : {}),
    attempts,
    stopgaps: stopgapsOf(issue),
    ...(issue.payOnProof ? { payOnProof: payOnProofLine(issue) } : {}),
    timeline: timelineOf(issue),
    generatedAt,
    footer: `Generated by LemonAid on ${generatedAt.et}. Photos are stored with their capture time. This is a record, not legal advice.`,
  };
}
