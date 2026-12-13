import type { IssueEvent, RepairIssue, Role } from "../../../shared/contract.ts";

/**
 * Pay on proof (P4): the resident sees that the landlord's payment to their pro is
 * held until they confirm, but not the amount. The price is between the landlord
 * and their pro, and a number on the resident's screen would only add pressure to confirm.
 */
function withoutQuote(issue: RepairIssue): RepairIssue {
  if (issue.payOnProof?.amountUsd === undefined) return issue;
  const { amountUsd: _amount, ...hold } = issue.payOnProof;
  return { ...issue, payOnProof: hold };
}

/** Events from the resident's 311 practice run (String, escalate route). */
export const isPracticeRun = (e: IssueEvent) => e.kind.startsWith("string.");

/**
 * What each role may see of a record. The 311 practice run is the resident's
 * private prep: the renter alone decides whether and when to contact the city
 * (team decision, issue #7). So the landlord never gets its steps or its
 * session. The landlord may still see that the resident prepared a complaint
 * (status "escalated", as the proof package says).
 */
export function forRole(issue: RepairIssue, role: Role): RepairIssue {
  if (role === "tenant") return withoutQuote(issue);
  const { escalation: _private, ...rest } = issue;
  return { ...rest, events: issue.events.filter((e) => !isPracticeRun(e)) };
}
