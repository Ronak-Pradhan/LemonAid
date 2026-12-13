import type { IssueEvent, PublicIssue, NYC311Details, NYC311Filing } from "@shared/contract";
import { intlLocale } from "../../lib/locale.ts";

/**
 * The 311 run as the screen sees it. The server (netlify/server/routes/escalate.ts)
 * records each step as an issue event whose text is `stepText` in
 * netlify/server/lib/string/run311.ts; keep TEXT_TO_STEP in sync with it.
 */
export type StepKey = "started" | "open" | "problem" | "location" | "address" | "apartment" | "contact" | "review" | "failed";

const TEXT_TO_STEP: Record<string, StepKey> = {
  "Started the demo replay.": "started",
  "Started the live practice session.": "started",
  "Opened the practice form.": "open",
  "Filled in the problem.": "problem",
  "Selected apartment as the location.": "location",
  "Filled in the building address.": "address",
  "Filled in the apartment number.": "apartment",
  "Handed contact entry to the tenant.": "contact",
  "Stopped at Review. Nothing was filed.": "review",
  "Session interrupted before Review.": "failed",
};

const STEP_KEYS = new Set<string>(Object.values(TEXT_TO_STEP));

/** The run step an event records: `params.step` from the server, else its English text (older records). */
export function stepOfEvent(e: IssueEvent): StepKey | null {
  if (e.kind === "string.started") return "started";
  if (e.kind === "string.failed") return "failed";
  const step = e.params?.step;
  if (typeof step === "string" && STEP_KEYS.has(step)) return step as StepKey;
  return TEXT_TO_STEP[e.text] ?? null;
}

/** Steps String takes after it starts (open ... review). */
export const TOTAL_STEPS = 7;

/** One run-log row. `text` is the server's English line; screens localize it from `key` (stepLine in StepLog.tsx). */
export type RunRow = { key: StepKey | null; at: string; ms: number; text: string };

/** The latest run's events (from its "string.started" on), with the time each step took. */
export function latestRun(issue: PublicIssue): RunRow[] {
  let start = -1;
  issue.events.forEach((e, i) => {
    if (e.kind === "string.started") start = i;
  });
  if (start === -1) return [];
  const events: IssueEvent[] = issue.events.slice(start).filter((e) => e.kind.startsWith("string."));
  return events.map((e, i) => {
    const key = stepOfEvent(e);
    const prev = events[i - 1];
    return {
      key,
      at: e.at,
      ms: prev ? Math.max(0, Date.parse(e.at) - Date.parse(prev.at)) : 0,
      text: e.text,
    };
  });
}

export type Phase = "consent" | "running" | "yourTurn" | "review" | "failed";

export function phaseOf(issue: PublicIssue, rows: RunRow[], interrupted: boolean): Phase {
  if (!issue.escalation) return "consent";
  const keys = new Set(rows.map((r) => r.key));
  if (issue.escalation.stoppedAt === "review" || keys.has("review")) return "review";
  if (keys.has("failed") || interrupted) return "failed";
  if (keys.has("contact")) return "yourTurn";
  return "running";
}

/** "1.2 sec", "1,2 s", "1.2秒": the reader's own short unit for seconds. */
export function seconds(ms: number, lang: string): string {
  return new Intl.NumberFormat(intlLocale(lang), { style: "unit", unit: "second", unitDisplay: "short", minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(ms / 1000);
}

/** Public 311 help page for the repair's problem (read-only; the tenant files there themselves). */
export function cityPage(category: PublicIssue["category"]): string {
  return category === "heat_hot_water"
    ? "https://portal.311.nyc.gov/article/?kanumber=KA-01036"
    : "https://portal.311.nyc.gov/article/?kanumber=KA-01074";
}

export type { NYC311Details, NYC311Filing } from "@shared/contract";
export type FilingResponse = {
  details: NYC311Details; filing: NYC311Filing | null; enabled: boolean;
  mode: "live" | "demo"; manualUrl: string;
};
export function canSubmit(filing: NYC311Filing | null): boolean {
  return !filing || filing.state === "ready";
}
export function officialUrl(url: string | undefined, category: PublicIssue["category"]): string {
  try {
    const parsed = new URL(url ?? "");
    if (parsed.protocol === "https:" && parsed.hostname === "portal.311.nyc.gov") return parsed.href;
  } catch { /* Use the category's official article. */ }
  return cityPage(category);
}
