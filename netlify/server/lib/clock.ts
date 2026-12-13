import type { Category, HpdClass, IssueStatus, PublicIssue, RepairIssue, Severity } from "../../../shared/contract.ts";

export type ClockState = {
  sinceNoticeHours: number;
  attempts: number;
  nextAction: string;
  targetLabel: string;
  hpdClass: HpdClass;
  ifCitedText: string;
};

const HOUR = 3_600_000;
const target: Record<HpdClass, string> = { A: "30 days", B: "7 days", C: "1 day" };
const next: Record<IssueStatus, string> = {
  open: "Ask the landlord to acknowledge the notice and schedule a repair.",
  claimed: "Schedule the repair and add an after-photo when the work is done.",
  fixed_pending: "Confirm the repair or report that the problem continues.",
  confirmed: "The resident confirmed the repair. View the repair record.",
  not_disputed: "The dispute window ended. View the repair record.",
  escalated: "Follow up on the 311 complaint with the repair record.",
};

export function hpdClassFor(category: Category, severity: Severity): HpdClass {
  if (category === "heat_hot_water" || category === "safety_structural" || severity === "high") return "C";
  return severity === "medium" ? "B" : "A";
}

export function clockState(issue: PublicIssue, now = new Date()): ClockState {
  const notice = Date.parse(issue.noticeSentAt ?? "");
  const hpdClass = issue.hpdClass;
  return {
    sinceNoticeHours: Number.isFinite(notice) ? Math.max(0, (+now - notice) / HOUR) : 0,
    attempts: issue.attempts.length,
    nextAction: issue.status === "open" && !issue.noticeSentAt ? "Send the letter to the landlord." : next[issue.status],
    targetLabel: `Our target: fixed within ${target[hpdClass]} of notice.`,
    hpdClass,
    ifCitedText: `If cited, this condition is likely HPD Class ${hpdClass}.`,
  };
}

/** Shared by read-time resolution and the scheduled tick. */
export async function resolveStatus(
  issue: RepairIssue,
  now: Date,
  coldNightSeen: (since: string) => Promise<boolean>,
): Promise<RepairIssue> {
  const attempt = issue.attempts.at(-1);
  if (issue.status !== "fixed_pending" || !attempt?.fixedAt || attempt.outcome) return issue;
  const elapsed = +now - Date.parse(attempt.fixedAt);
  if (!Number.isFinite(elapsed) || elapsed < 72 * HOUR) return issue;
  if (issue.category === "heat_hot_water" && !(await coldNightSeen(attempt.fixedAt))) return issue;
  return {
    ...issue,
    status: "not_disputed",
    attempts: [...issue.attempts.slice(0, -1), { ...attempt, outcome: "not_disputed" }],
    events: [...issue.events, {
      at: now.toISOString(), actor: "system", kind: "attempt.not_disputed",
      text: `The dispute window for attempt ${attempt.n} ended without a resident dispute.`,
    }],
  };
}
