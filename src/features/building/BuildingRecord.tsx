

import { CircleCheck, MessageSquareText } from "lucide-react";
import BuildingMap from "./BuildingMap";
import { useState } from "react";
import type { BuildingResponse, Category, CategoryHistory, TimelineEvent } from "../../../shared/contract.ts";
import { CATEGORY_META, formatDate, linkClass, panelClass, plural, todayInNyc } from "./ui";

const SOURCE: Record<TimelineEvent["source"], string> = {
  "311": "311 complaint",
  hpd: "HPD violation",
  tenant: "Tenant report",
};

// Ink ramp for city records; tenant reports use teal.
const RAMP = ["#e4e7ec", "#b8c0cc", "#7d8ba0", "#44546f", "#14213d"];

const MONTHS = 36;
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** NYC heat season runs October 1 to May 31. Returns the start of the current or most recent one. */
function heatSeasonStart(today: string) {
  const [year, month] = today.split("-").map(Number);
  return `${month >= 10 ? year : year - 1}-10-01`;
}

function lastMonths(today: string) {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: MONTHS }, (_, i) => {
    const d = new Date(Date.UTC(year, month - 1 - (MONTHS - 1 - i), 1));
    return { key: d.toISOString().slice(0, 7), year: d.getUTCFullYear(), month: d.getUTCMonth() };
  });
}

const total = (c: CategoryHistory) => c.city.complaints_2y + c.city.open_violations + c.tenant_reports.count;

function Hero({ data, today }: { data: BuildingResponse; today: string }) {
  const active = data.categories.filter((c) => total(c) > 0).sort((a, b) => total(b) - total(a));
  const seasonStart = heatSeasonStart(today);
  const heatThisSeason = data.timeline.filter(
    (t) => t.source === "311" && t.category === "heat_hot_water" && t.date >= seasonStart,
  ).length;

  let category: Category;
  let number: number;
  let caption: string;
  if (heatThisSeason > 0) {
    category = "heat_hot_water";
    number = heatThisSeason;
    caption = `heat and hot water complaints to 311 this heating season, since ${formatDate(seasonStart)}`;
  } else if (active.length > 0) {
    const top = active[0];
    category = top.category;
    const useComplaints = top.city.complaints_2y >= top.city.open_violations;
    number = useComplaints ? top.city.complaints_2y : top.city.open_violations;
    caption = `${CATEGORY_META[category].label.toLowerCase()} ${
      useComplaints ? (number === 1 ? "complaint" : "complaints") + " in the last 2 years" : `open ${number === 1 ? "violation" : "violations"}`
    }`;
  } else {
    return null;
  }

  // Monthly strip for the headline category.
  const months = lastMonths(today);
  const counts = new Map<string, number>();
  const tenantMonths = new Set<string>();
  for (const t of data.timeline) {
    if (t.category !== category) continue;
    const key = t.date.slice(0, 7);
    if (t.source === "tenant") tenantMonths.add(key);
    else counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const values = months.map((m) => counts.get(m.key) ?? 0);
  const max = Math.max(1, ...values);
  const peak = months[values.indexOf(Math.max(...values))];
  const shade = (v: number) => RAMP[v === 0 ? 0 : Math.min(4, 1 + Math.floor((v / max) * 3.999))];
  const stripTotal = values.reduce((a, b) => a + b, 0);
  const Icon = CATEGORY_META[category].icon;

  return (
    <section aria-labelledby="record-number" className="space-y-5">
      <div>
        <p className="flex items-center gap-2 font-bold text-ink-soft">
          <Icon aria-hidden className="size-5" /> City records show
        </p>
        <p id="record-number" className="mt-1 text-7xl leading-none font-bold tracking-tight tabular-nums sm:text-8xl">
          {number.toLocaleString("en-US")}
        </p>
        <p className="mt-2 max-w-md text-lg text-ink-soft">{caption}</p>
      </div>

      <figure className="space-y-2">
        <figcaption className="font-bold">
          {CATEGORY_META[category].label}, month by month, last 3 years
        </figcaption>
        <div
          role="img"
          aria-label={`${plural(stripTotal, "city record")} for ${CATEGORY_META[category].label} in the last 3 years. The busiest month was ${MONTH_NAMES[peak.month]} ${peak.year}.${tenantMonths.size ? " Tenant reports are marked." : ""}`}
          className="grid h-24 grid-cols-[repeat(36,minmax(0,1fr))] items-end gap-px"
        >
          {months.map((m, i) => (
            <div key={m.key} className="relative flex h-full flex-col justify-end">
              {tenantMonths.has(m.key) && (
                <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-slate-900 ring-2 ring-white" />
              )}
              <div
                className="rounded-[1px]"
                style={{ height: `${20 + (values[i] / max) * 80}%`, background: shade(values[i]) }}
                title={`${MONTH_NAMES[m.month]} ${m.year}: ${values[i]}`}
              />
            </div>
          ))}
        </div>
        <div aria-hidden className="grid grid-cols-[repeat(36,minmax(0,1fr))] text-sm text-muted">
          {months.map((m) => (
            <span key={m.key} className="whitespace-nowrap">
              {m.month === 0 ? m.year : ""}
            </span>
          ))}
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-[1px] bg-ink" /> More city records
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-[1px]" style={{ background: RAMP[1] }} /> Fewer
          </span>
          {tenantMonths.size > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full bg-teal" /> Tenant report
            </span>
          )}
        </p>
      </figure>
    </section>
  );
}

function CategoryRows({ categories }: { categories: CategoryHistory[] }) {
  const active = categories.filter((c) => total(c) > 0).sort((a, b) => total(b) - total(a));
  const max = Math.max(1, ...active.map((c) => c.city.complaints_2y + c.city.open_violations));
  return (
    <section aria-labelledby="by-problem" className={panelClass}>
      <h3 id="by-problem" className="text-xl font-bold">
        By problem
      </h3>
      <ul className="mt-3 divide-y divide-line">
        {active.map((c) => {
          const { icon: Icon, label } = CATEGORY_META[c.category];
          return (
            <li key={c.category} className="py-3">
              <div className="flex items-center gap-2 font-bold">
                <Icon aria-hidden className="size-5 shrink-0" /> {label}
              </div>
              <div className="mt-2 h-2 rounded-full bg-paper">
                <div
                  className="h-2 rounded-full bg-ink"
                  style={{ width: `${((c.city.complaints_2y + c.city.open_violations) / max) * 100}%` }}
                />
              </div>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                <span>{plural(c.city.complaints_2y, "complaint")} in 2 years</span>
                {c.city.open_violations > 0 && (
                  <span className="font-bold text-high">{plural(c.city.open_violations, "open violation")}</span>
                )}
                {c.tenant_reports.count > 0 && (
                  <span className="font-bold text-teal">{plural(c.tenant_reports.count, "tenant report")}</span>
                )}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Timeline({ timeline, today }: { timeline: TimelineEvent[]; today: string }) {
  const [visible, setVisible] = useState(12);
  return (
    <section aria-labelledby="history" className={panelClass}>
      <h3 id="history" className="text-xl font-bold">
        History
      </h3>
      <p className="text-muted">{plural(timeline.length, "record")}, newest first</p>
      <ol className="mt-3 space-y-1">
        {timeline.slice(0, visible).map((t, i) => {
          const tenant = t.source === "tenant";
          const Icon = CATEGORY_META[t.category].icon;
          return (
            <li
              key={i}
              className={`grid grid-cols-[6.5rem_1fr] gap-3 rounded-lg px-3 py-2 ${tenant ? "bg-teal-wash" : ""}`}
            >
              <span className="text-muted tabular-nums">{formatDate(t.date)}</span>
              <span className="min-w-0">
                <span className={`flex items-center gap-1.5 font-bold ${tenant ? "text-teal-dark" : ""}`}>
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {SOURCE[t.source]}
                  {tenant && t.date === today && (
                    <span className="rounded bg-slate-900 px-1.5 text-sm text-white">New</span>
                  )}
                </span>
                <span className="block break-words">{t.text}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {timeline.length > visible && (
        <button className={linkClass} onClick={() => setVisible(visible + 40)}>
          Show {Math.min(40, timeline.length - visible)} more
        </button>
      )}
    </section>
  );
}

export default function BuildingRecord({ data }: { data: BuildingResponse }) {
  const today = todayInNyc();
  // A report that covers several problems arrives once per problem; show its note once.
  const seen = new Set<string>();
  const timeline = [...data.timeline]
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((t) => {
      if (t.source !== "tenant") return true;
      const key = `${t.date}|${t.text}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const active = data.categories.filter((c) => total(c) > 0).sort((a, b) => total(b) - total(a));
  // A report can cover several problems, so the largest per-problem count is the safe lower bound.
  const tenantCount = Math.max(0, ...data.categories.map((c) => c.tenant_reports.count));
  const cityCount = timeline.filter((t) => t.source !== "tenant").length;
  const { building } = data;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-10">
      <div className="space-y-5 lg:sticky lg:top-6">
        <header>
          <h2 className="text-3xl leading-tight font-bold">{building.address.replace(/, NY, USA$/, "")}</h2>
          <p className="mt-1 text-muted">
            {building.borough}, tax lot {building.bbl}
          </p>
        </header>
        <BuildingMap lat={building.lat} lon={building.lon} address={building.address} />
        {tenantCount > 0 && (
          <p className="flex gap-3 rounded-xl border-2 border-teal bg-teal-wash p-4">
            <MessageSquareText aria-hidden className="mt-0.5 size-6 shrink-0 text-teal" />
            <span>
              <strong>{plural(tenantCount, "tenant report")}</strong> submitted for this building, shown next to{" "}
              {plural(cityCount, "city record")}.
            </span>
          </p>
        )}
      </div>

      <div className="space-y-6">
        {active.length === 0 ? (
          <section className={`${panelClass} flex gap-3`}>
            <CircleCheck aria-hidden className="size-7 shrink-0 text-teal" />
            <div>
              <h3 className="text-xl font-bold">No recent complaints or open violations found</h3>
              <p className="mt-1">
                The city search found no HPD complaints in the past two years and no open HPD violations. Ask the landlord the questions
                below before you sign.
              </p>
            </div>
          </section>
        ) : (
          <>
            <Hero data={data} today={today} />
            <CategoryRows categories={data.categories} />
          </>
        )}

        <section aria-labelledby="ask" className={panelClass}>
          <h3 id="ask" className="text-xl font-bold">
            Ask the landlord before signing
          </h3>
          <ul className="mt-3 list-disc space-y-2 pl-5">
            {(active.length ? active.slice(0, 4).map((c) => c.category) : (["heat_hot_water", "mold_leak", "pests"] as Category[])).map(
              (c) => (
                <li key={c}>{CATEGORY_META[c].question}</li>
              ),
            )}
          </ul>
        </section>

        {timeline.length > 0 && <Timeline timeline={timeline} today={today} />}
      </div>
    </div>
  );
}
