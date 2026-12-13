import { CATEGORIES, CATEGORY_LABELS } from "../../../../shared/contract.ts";
import type { BuildingInfo, BuildingResponse, Category, CategoryHistory, TenantReport, TimelineEvent } from "../../../../shared/contract.ts";
import { complaintCategory, violationCategory } from "./categories.ts";
import type { getCityRecords } from "./nyc.ts";

type CityRecords = Awaited<ReturnType<typeof getCityRecords>>;

type ReportForBuilding = Pick<TenantReport, "bbl" | "categories" | "created_at" | "note">;

const nycDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "America/New_York",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function twoYearsBefore(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  const lastDayOfMonth = new Date(Date.UTC(year - 2, month, 0)).getUTCDate();
  return new Date(Date.UTC(year - 2, month - 1, Math.min(day, lastDayOfMonth)))
    .toISOString()
    .slice(0, 10);
}

function updateLastDate(summary: { last_date?: string }, date: string) {
  if (!summary.last_date || date > summary.last_date) summary.last_date = date;
}

export function buildHistory(
  building: BuildingInfo,
  { complaints, violations }: CityRecords,
  reports: readonly ReportForBuilding[],
  now = new Date(),
): BuildingResponse {
  const today = nycDate.format(now);
  const cutoff = twoYearsBefore(today);
  const categories = new Map<Category, CategoryHistory>();
  const timeline: TimelineEvent[] = [];

  for (const category of CATEGORIES) {
    categories.set(category, {
      category,
      city: { complaints_2y: 0, open_violations: 0 },
      tenant_reports: { count: 0 },
    });
  }

  // Add tenant entries first so a report made today leads city records on the same date.
  for (const report of reports) {
    if (report.bbl !== building.bbl) continue;
    const created = Date.parse(report.created_at);
    if (!Number.isFinite(created)) continue;
    const date = nycDate.format(created);
    const note = report.note?.trim();

    for (const category of new Set(report.categories)) {
      const summary = categories.get(category)?.tenant_reports;
      if (!summary) continue;
      summary.count++;
      updateLastDate(summary, date);
      timeline.push({
        date,
        source: "tenant",
        category,
        text: note || `Anonymous tenant report: ${CATEGORY_LABELS[category]}`,
      });
    }
  }

  for (const complaint of complaints) {
    const date = complaint.created_date?.slice(0, 10);
    if (!date) continue;
    const category = complaintCategory(complaint.complaint_type, complaint.descriptor, complaint.descriptor_2);
    const summary = categories.get(category)!.city;
    if (date >= cutoff && date <= today) summary.complaints_2y++;
    updateLastDate(summary, date);

    const text = complaint.complaint_type?.trim() || `${CATEGORY_LABELS[category]} complaint`;
    const particulars = [...new Set([complaint.descriptor, complaint.descriptor_2]
      .map((value) => value?.trim().toLowerCase())
      .filter((value) => value && value !== "n/a"))].join(", ");
    timeline.push({
      date,
      source: "311",
      category,
      text: particulars ? `${text} (${particulars})` : text,
    });
  }

  for (const violation of violations) {
    const category = violationCategory(violation.novdescription);
    const summary = categories.get(category)!.city;
    const status = violation.violationstatus?.trim().toLowerCase();
    if (status === "open") summary.open_violations++;

    const date = (violation.inspectiondate || violation.novissueddate)?.slice(0, 10);
    if (!date) continue;
    updateLastDate(summary, date);

    const details = [
      violation.class && `Class ${violation.class}`,
      status === "close" ? "closed" : status,
    ].filter(Boolean).join(", ");
    const text = `${CATEGORY_LABELS[category]} violation`;
    timeline.push({
      date,
      source: "hpd",
      category,
      text: details ? `${text} (${details})` : text,
      ...(violation.class ? { violationClass: violation.class.trim() } : {}),
      ...(status === "open" || status === "close" ? { status: status === "open" ? "open" as const : "closed" as const } : {}),
    });
  }

  timeline.sort((a, b) => b.date.localeCompare(a.date));
  return { building, categories: [...categories.values()], timeline };
}
