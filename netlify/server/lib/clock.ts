// Repair clock (F2): time since notice, attempts, next action, HPD class with
// "if cited" wording. Pure functions of (issue, now); computed on every read and
// push, never stored, so it is right after the server wakes from sleep.
//
// Wording rules (spec F2): our response targets are labeled "Our target: ...",
// never as legal deadlines. The HPD class is what a violation would likely be
// "if cited"; we never say a violation exists.
//
// HPD class definitions and sources:
// - A non-hazardous, B hazardous, C immediately hazardous; heat and hot water,
//   lead-based paint, mold, mice/cockroaches/rats and self-closing doors are
//   listed under class C:
//   https://www.nyc.gov/site/hpd/services-and-information/clear-violations.page
// - Mold: under 10 sq ft in a room is A, 10-29 sq ft is B, 30+ sq ft is C. Mice,
//   rats or cockroaches are C; other pests are B (Local Law 55 of 2018):
//   https://www.nyc.gov/site/hpd/services-and-information/indoor-allergen-hazards-mold-and-pests.page
// - Heat season is Oct 1 to May 31; hot water (120F) is required all year:
//   https://www.nyc.gov/site/hpd/services-and-information/heat-and-hot-water-information.page
// - Lead: peeling paint in pre-1960 buildings with a child under 6 is presumed lead (Local Law 1 of 2004):
//   https://www.nyc.gov/site/hpd/services-and-information/lead-based-paint.page
import type { Category, ClockState, HpdClass, RepairIssue, Severity } from "../../../shared/contract.ts";

const HOUR_MS = 3600 * 1000;
const NY = "America/New_York";
export const DISPUTE_HOURS = 72;

/** Our response target per class, in hours. Ours, not HPD's correction periods. */
export const TARGET_HOURS: Record<HpdClass, number> = { C: 24, B: 7 * 24, A: 30 * 24 };

/**
 * The class HPD would likely give this condition if an inspector cited it.
 * Severity comes from the photo check, so it can only nudge the class where HPD
 * itself splits a category by how bad it is; it cannot measure square feet.
 */
export function hpdClassFor(category: Category, severity: Severity): HpdClass {
  switch (category) {
    case "heat_hot_water": // no heat in season and no hot water all year are both class C
    case "lead_paint":
      return "C";
    case "pests": // mice, rats and cockroaches (the usual photo) are C; other pests are B
      return severity === "low" ? "B" : "C";
    case "mold_leak": // A to C by square feet, which a photo cannot measure: assume the middle
      return "B";
    case "plumbing":
    case "electrical":
      return severity === "high" ? "C" : "B";
    case "safety_structural":
      return severity === "low" ? "B" : "C";
    default:
      return severity === "high" ? "B" : "A";
  }
}

/** True from Oct 1 through May 31, New York date. */
export function inHeatSeason(now: Date): boolean {
  const month = Number(new Intl.DateTimeFormat("en-US", { timeZone: NY, month: "numeric" }).format(now));
  return month >= 10 || month <= 5;
}

const CLASS_NAME: Record<HpdClass, string> = {
  A: "class A (non-hazardous)",
  B: "class B (hazardous)",
  C: "class C (immediately hazardous)",
};

function ifCited(category: Category, hpdClass: HpdClass, now: Date): string {
  const base = `If cited by HPD, this would likely be a ${CLASS_NAME[hpdClass]} violation.`;
  switch (category) {
    case "heat_hot_water":
      return inHeatSeason(now)
        ? "It is heat season (Oct 1 to May 31): no heat or no hot water is a class C (immediately hazardous) violation if cited."
        : "Outside heat season (Oct 1 to May 31) heat is not required, but no hot water is still a class C (immediately hazardous) violation if cited.";
    case "mold_leak":
      return `${base} For mold, HPD goes by size if cited: under 10 sq ft in a room is class A, 10 to 29 sq ft is class B, 30 sq ft or more is class C.`;
    case "pests":
      return `${base} Mice, rats or cockroaches are class C if cited; other pests are class B.`;
    case "lead_paint":
      return `${base} In a building built before 1960 where a child under 6 lives, peeling paint is presumed to be lead paint.`;
    default:
      return base;
  }
}

/** "1 day 6 hours", "20 hours", "45 minutes". */
export function duration(ms: number): string {
  const mins = Math.max(0, Math.floor(ms / 60_000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
  if (d > 0) return h > 0 ? `${plural(d, "day")} ${plural(h, "hour")}` : plural(d, "day");
  if (h > 0) return plural(h, "hour");
  return plural(mins % 60, "minute");
}

function when(ms: number): string {
  return new Intl.DateTimeFormat("en-US", { timeZone: NY, month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(
    new Date(ms),
  );
}

function targetPhrase(hours: number): string {
  return hours <= 24 ? "within 1 day" : `within ${hours / 24} days`;
}

function targetLabel(issue: RepairIssue, hpdClass: HpdClass, now: Date): string {
  const hours = TARGET_HOURS[hpdClass];
  const base = `Our target: fixed ${targetPhrase(hours)} of the letter`;
  if (!issue.noticeSentAt) return `${base}.`;
  const start = Date.parse(issue.noticeSentAt);
  const due = start + hours * HOUR_MS;
  const fixedAt = issue.attempts.at(-1)?.fixedAt;
  const fixedDone = fixedAt && issue.status !== "claimed" && issue.status !== "open";
  if (fixedDone) {
    const took = Date.parse(fixedAt) - start;
    return `${base}. Marked fixed after ${duration(took)}, ${took <= hours * HOUR_MS ? "within" : "past"} the target.`;
  }
  const elapsed = now.getTime() - start;
  if (now.getTime() > due) return `${base}. Missed: ${duration(elapsed)} so far.`;
  return `${base} (by ${when(due)}). ${duration(elapsed)} so far.`;
}

function nextAction(issue: RepairIssue): string {
  const attempt = issue.attempts.at(-1);
  switch (issue.status) {
    case "open":
      return issue.noticeSentAt
        ? "The landlord opens their link and claims the repair."
        : "The resident sends the repair letter. The clock starts then.";
    case "claimed":
      if (attempt?.precheck && !attempt.precheck.pass) {
        return `Retake the after-photo for attempt ${attempt.n}: it did not pass the photo check.`;
      }
      return `The landlord or pro fixes it and takes a live after-photo for attempt ${attempt?.n ?? 1}.`;
    case "fixed_pending": {
      const until = attempt?.fixedAt ? ` (until ${when(Date.parse(attempt.fixedAt) + DISPUTE_HOURS * HOUR_MS)})` : "";
      const heat = issue.category === "heat_hot_water" ? " For heat, it closes only after a night at or below 55F outside." : "";
      return `The resident confirms the fix or taps "Still not fixed" within 72 hours${until}. No answer closes it as not disputed.${heat}`;
    }
    case "confirmed":
      return "Nothing. The resident confirmed the repair.";
    case "not_disputed":
      return "Nothing. It closed as not disputed: the resident did not answer within 72 hours.";
    case "escalated":
      return "The resident reviews the 311 complaint and presses Submit themselves.";
  }
}

export function clockState(issue: RepairIssue, now: Date): ClockState {
  const hpdClass = hpdClassFor(issue.category, issue.detected[0]?.severity ?? "medium");
  const since = issue.noticeSentAt ? Math.max(0, now.getTime() - Date.parse(issue.noticeSentAt)) : 0;
  return {
    sinceNoticeHours: Math.round(since / HOUR_MS * 10) / 10,
    attempts: issue.attempts.length,
    nextAction: nextAction(issue),
    targetLabel: targetLabel(issue, hpdClass, now),
    hpdClass,
    ifCitedText: ifCited(issue.category, hpdClass, now),
  };
}
