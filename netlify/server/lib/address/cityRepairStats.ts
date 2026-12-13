import type { Complaint, Violation } from "../nyc/nyc.ts";
import { complaintCategory } from "../nyc/categories.ts";

const DAY = 86400000;

export type ClosureStats = {
  medianDays: number;
  sampleSize: number;
};

function duration(from?: string, to?: string): number | null {
  if (!from || !to) return null;
  const start = Date.parse(from);
  const end = Date.parse(to);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return (end - start) / DAY;
}

function summarize(values: number[]): ClosureStats | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
  return {
    medianDays: Math.round(median * 10) / 10,
    sampleSize: sorted.length
  };
}

export function calculateCityRepairStats(
  complaints: Complaint[],
  violations: Violation[],
  now = new Date()
) {
  const cutoff = new Date(now);
  cutoff.setUTCFullYear(cutoff.getUTCFullYear() - 2);

  const recent = (date?: string) => {
    const time = date ? Date.parse(date) : NaN;
    return Number.isFinite(time) &&
      time >= cutoff.getTime() &&
      time <= now.getTime();
  };

  const complaintDays: number[] = [];
  const violationDays: number[] = [];
  const categories = new Map<string, number[]>();
  let openViolations = 0;
  let closedViolations = 0;

  const add = (category: string, days: number) => {
    const existing = categories.get(category) ?? [];
    existing.push(days);
    categories.set(category, existing);
  };

  for (const row of complaints) {
    if (!recent(row.created_date)) continue;
    if (row.status?.trim().toLowerCase() !== "closed") continue;
    if (!recent(row.closed_date)) continue;

    const days = duration(row.created_date, row.closed_date);
    if (days === null) continue;

    complaintDays.push(days);
    add(
      complaintCategory(row.complaint_type, row.descriptor, row.descriptor_2),
      days
    );
  }

  for (const row of violations) {
    const status = row.violationstatus?.trim().toLowerCase();

    if (status === "open") openViolations++;
    if (status !== "close" && status !== "closed") continue;

    closedViolations++;

    if (!recent(row.novissueddate)) continue;
    if (!recent(row.currentstatusdate)) continue;

    const days = duration(row.novissueddate, row.currentstatusdate);
    if (days === null) continue;

    violationDays.push(days);
  }

  return {
    complaints: summarize(complaintDays),
    violations: summarize(violationDays),
    openViolations,
    closedViolations,
    periodYears: 2,
    categories: [...categories.entries()].flatMap(([category, values]) => {
      const stats = summarize(values);
      return stats ? [{ category, ...stats }] : [];
    }).sort((a, b) => b.sampleSize - a.sampleSize)
  };
}

export type CityRepairStats = ReturnType<typeof calculateCityRepairStats>;
