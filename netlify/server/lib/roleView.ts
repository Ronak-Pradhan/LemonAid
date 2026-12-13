import type { IssueEvent, RepairIssue, Role } from "../../../shared/contract.ts";

/** Events from the resident's 311 practice run (String, escalate route). */
export const isPracticeRun = (e: IssueEvent) => e.kind.startsWith("string.");

/**
 * What each role may see of a record. The 311 practice run is the resident's
 * private prep: the renter alone decides whether and when to contact the city
 * (team decision, issue #7). So the landlord and the pro never get its steps or
 * its session. The landlord may still see that the resident prepared a complaint
 * (status "escalated", as the proof package says); the pro does not need to know,
 * so its status reads as the repair's own state.
 */
export function forRole(issue: RepairIssue, role: Role): RepairIssue {
  if (role === "tenant") return issue;
  const { escalation: _private, ...rest } = issue;
  const status = role === "pro" && issue.status === "escalated" ? (issue.claimedAt ? "claimed" : "open") : issue.status;
  return { ...rest, status, events: issue.events.filter((e) => !isPracticeRun(e)) };
}
