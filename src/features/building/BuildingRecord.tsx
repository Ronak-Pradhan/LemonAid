import { useState } from "react";
import { CircleCheck, MessageSquareText } from "lucide-react";
import type { BuildingResponse, Category, CategoryHistory, TimelineEvent } from "@shared/contract";
import { Button, CATEGORY_ICON, Card, Figure, cx } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { BuildingMap } from "./BuildingMap.tsx";
import { useT9, type T9 } from "./strings.ts";

/*
  The building record (E4 + E5), ported from LemonAid 1's BuildingRecord: one headline
  number, a 36-month strip, problems ranked, questions for the landlord, the timeline.
*/

const MONTHS = 36;

/** GeoSearch labels are upper case ("260 OCEAN PARKWAY, Brooklyn, NY, USA"): show "260 Ocean Parkway, Brooklyn". */
function displayAddress(label: string) {
  const [street, ...rest] = label.replace(/, NY, USA$/, "").split(", ");
  const nice = street.toLowerCase().replace(/\b([a-z])/g, (c) => c.toUpperCase()).replace(/\b(\d+)(St|Nd|Rd|Th)\b/g, (_, n: string, s: string) => n + s.toLowerCase());
  return [nice, ...rest].join(", ");
}

const total = (c: CategoryHistory) => c.city.complaints_2y + c.city.open_violations + c.tenant_reports.count;

/** Today in New York as YYYY-MM-DD. */
const todayInNyc = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/New_York" });

/** NYC heat season runs October 1 to May 31: start of the current or most recent one. */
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

function useFormat() {
  const { lang } = useLang();
  const locale = lang === "es" ? "es-US" : "en-US";
  return {
    date: (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }),
    month: (year: number, month: number) => new Date(Date.UTC(year, month, 15)).toLocaleDateString(locale, { year: "numeric", month: "long", timeZone: "UTC" }),
    n: (v: number) => v.toLocaleString(locale),
  };
}

function Hero({ data, today }: { data: BuildingResponse; today: string }) {
  const t9 = useT9();
  const { t } = useLang();
  const f = useFormat();
  const active = data.categories.filter((c) => total(c) > 0).sort((a, b) => total(b) - total(a));
  const seasonStart = heatSeasonStart(today);
  const heatThisSeason = data.timeline.filter((e) => e.source === "311" && e.category === "heat_hot_water" && e.date >= seasonStart).length;

  let category: Category;
  let number: number;
  let caption: string;
  if (heatThisSeason > 0) {
    category = "heat_hot_water";
    number = heatThisSeason;
    caption = t9("b.hero.heat", { date: f.date(seasonStart) });
  } else if (active.length > 0) {
    const top = active[0];
    category = top.category;
    const label = t(`cat.${category}`).toLowerCase();
    const useComplaints = top.city.complaints_2y >= top.city.open_violations;
    number = useComplaints ? top.city.complaints_2y : top.city.open_violations;
    caption = useComplaints
      ? t9(number === 1 ? "b.hero.complaint" : "b.hero.complaints", { category: label })
      : t9(number === 1 ? "b.hero.open1" : "b.hero.open", { category: label });
  } else {
    return null;
  }

  // Monthly strip for the headline category.
  const months = lastMonths(today);
  const counts = new Map<string, number>();
  const tenantMonths = new Set<string>();
  for (const e of data.timeline) {
    if (e.category !== category) continue;
    const key = e.date.slice(0, 7);
    if (e.source === "tenant") tenantMonths.add(key);
    else counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const values = months.map((m) => counts.get(m.key) ?? 0);
  const max = Math.max(1, ...values);
  const peak = months[values.indexOf(Math.max(...values))];
  const stripTotal = values.reduce((a, b) => a + b, 0);
  const shade = (v: number) => (v === 0 ? "bg-rule/70" : v / max > 0.66 ? "bg-ink" : v / max > 0.33 ? "bg-ink/70" : "bg-ink/45");
  const Icon = CATEGORY_ICON[category];
  const catLabel = t(`cat.${category}`);

  return (
    <section className="space-y-5">
      <div>
        <p className="flex items-center gap-2 font-semibold text-ink-2">
          <Icon aria-hidden className="size-5" /> {t9("b.hero.kicker")}
        </p>
        <Figure className="mt-2" value={f.n(number)} caption={caption} />
      </div>

      {stripTotal > 0 && (
      <figure className="space-y-2">
        <figcaption className="font-semibold">{t9("b.strip.title", { category: catLabel })}</figcaption>
        <div
          role="img"
          aria-label={t9("b.strip.aria", { count: f.n(stripTotal), category: catLabel, peak: f.month(peak.year, peak.month) })}
          className="grid h-24 grid-cols-[repeat(36,minmax(0,1fr))] items-end gap-px"
        >
          {months.map((m, i) => (
            <div key={m.key} className="relative flex h-full flex-col justify-end">
              {tenantMonths.has(m.key) && <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-info ring-2 ring-sheet" />}
              <div className={cx("rounded-[1px]", shade(values[i]))} style={{ height: `${12 + (values[i] / max) * 88}%` }} title={`${f.month(m.year, m.month)}: ${values[i]}`} />
            </div>
          ))}
        </div>
        <div aria-hidden className="grid grid-cols-[repeat(36,minmax(0,1fr))] text-sm text-ink-2">
          {months.map((m) => (
            <span key={m.key} className="whitespace-nowrap tabular">
              {m.month === 0 ? m.year : ""}
            </span>
          ))}
        </div>
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-[1px] bg-ink" /> {t9("b.strip.more")}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block size-3 rounded-[1px] bg-ink/45" /> {t9("b.strip.fewer")}
          </span>
          {tenantMonths.size > 0 && (
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-2.5 rounded-full bg-info" /> {t9("b.strip.tenant")}
            </span>
          )}
        </p>
      </figure>
      )}
    </section>
  );
}

const count = (t9: T9, n: number, one: Parameters<T9>[0], many: Parameters<T9>[0]) => (n === 1 ? t9(one) : t9(many, { n: n.toLocaleString() }));

function CategoryRows({ categories }: { categories: CategoryHistory[] }) {
  const t9 = useT9();
  const { t } = useLang();
  const active = categories.filter((c) => total(c) > 0).sort((a, b) => total(b) - total(a));
  const max = Math.max(1, ...active.map((c) => c.city.complaints_2y + c.city.open_violations));
  return (
    <Card tone="record" title={t9("b.byProblem")}>
      <ul className="divide-y divide-rule">
        {active.map((c) => {
          const Icon = CATEGORY_ICON[c.category];
          return (
            <li key={c.category} className="py-3 first:pt-0 last:pb-0">
              <div className="flex items-center gap-2 font-semibold">
                <Icon aria-hidden className="size-5 shrink-0" /> {t(`cat.${c.category}`)}
              </div>
              <div className="mt-2 h-2 rounded-full bg-paper" aria-hidden>
                <div className="h-2 rounded-full bg-ink" style={{ width: `${((c.city.complaints_2y + c.city.open_violations) / max) * 100}%` }} />
              </div>
              <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
                <span className="tabular">{count(t9, c.city.complaints_2y, "b.complaint2y", "b.complaints2y")}</span>
                {c.city.open_violations > 0 && <span className="font-semibold text-alert tabular">{count(t9, c.city.open_violations, "b.openViolation", "b.openViolations")}</span>}
                {c.tenant_reports.count > 0 && <span className="font-semibold text-info tabular">{count(t9, c.tenant_reports.count, "b.tenantReport", "b.tenantReports")}</span>}
              </p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Timeline({ timeline, today }: { timeline: TimelineEvent[]; today: string }) {
  const t9 = useT9();
  const { t } = useLang();
  const f = useFormat();
  const [visible, setVisible] = useState(12);
  const SOURCE = { "311": t9("b.src.311"), hpd: t9("b.src.hpd"), tenant: t9("b.src.tenant") };
  return (
    <Card tone="record" title={t9("b.history")}>
      <p className="-mt-2 text-ink-2">{t9("b.history.count", { n: f.n(timeline.length) })}</p>
      <ol className="mt-3 space-y-1">
        {timeline.slice(0, visible).map((e, i) => {
          const tenant = e.source === "tenant";
          const Icon = CATEGORY_ICON[e.category];
          return (
            <li key={i} className={cx("grid gap-x-3 gap-y-0.5 sm:grid-cols-[7.5rem_1fr] rounded-[var(--radius-control)] px-3 py-2", tenant && "bg-info-tint")}>
              <span className="whitespace-nowrap text-ink-2 tabular">{f.date(e.date)}</span>
              <span className="min-w-0">
                <span className={cx("flex flex-wrap items-center gap-1.5 font-semibold", tenant && "text-info")}>
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {SOURCE[e.source]}
                  <span className="font-normal text-ink-2">· {t(`cat.${e.category}`)}</span>
                  {tenant && e.date === today && <span className="rounded-md bg-info px-1.5 text-sm text-sheet">{t9("b.new")}</span>}
                </span>
                <span className="block break-words">{e.text}</span>
              </span>
            </li>
          );
        })}
      </ol>
      {timeline.length > visible && (
        <Button variant="quiet" className="mt-2 px-3" onClick={() => setVisible(visible + 40)}>
          {t9("b.more", { n: Math.min(40, timeline.length - visible) })}
        </Button>
      )}
    </Card>
  );
}

export function BuildingRecord({ data }: { data: BuildingResponse }) {
  const t9 = useT9();
  const f = useFormat();
  const today = todayInNyc();
  // A report that covers several problems arrives once per problem; show its note once.
  const seen = new Set<string>();
  const timeline = [...data.timeline]
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((e) => {
      if (e.source !== "tenant") return true;
      const key = `${e.date}|${e.text}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  const active = data.categories.filter((c) => total(c) > 0).sort((a, b) => total(b) - total(a));
  // A report can cover several problems, so the largest per-problem count is the safe lower bound.
  const tenantCount = Math.max(0, ...data.categories.map((c) => c.tenant_reports.count));
  const cityCount = timeline.filter((e) => e.source !== "tenant").length;
  const { building } = data;
  const questions: Category[] = active.length ? active.slice(0, 4).map((c) => c.category) : ["heat_hot_water", "mold_leak", "pests"];

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-10">
      <div className="space-y-5 lg:sticky lg:top-6">
        <header>
          <h2 className="text-3xl font-extrabold">{displayAddress(building.address)}</h2>
          <p className="mt-1 text-ink-2 tabular">{t9("b.lot", { borough: building.borough, bbl: building.bbl })}</p>
        </header>
        <BuildingMap lat={building.lat} lon={building.lon} />
        {tenantCount > 0 && (
          <p className="flex gap-3 rounded-[var(--radius-surface)] border border-info/40 bg-info-tint p-4">
            <MessageSquareText aria-hidden className="mt-0.5 size-6 shrink-0 text-info" />
            <span>
              {t9("b.tenants", {
                tenants: `${f.n(tenantCount)} ${t9(tenantCount === 1 ? "b.unit.report" : "b.unit.reports")}`,
                city: `${f.n(cityCount)} ${t9(cityCount === 1 ? "b.unit.record" : "b.unit.records")}`,
              })}
            </span>
          </p>
        )}
      </div>

      <div className="space-y-6">
        {active.length === 0 ? (
          <Card tone="ok">
            <div className="flex gap-3">
              <CircleCheck aria-hidden className="size-7 shrink-0 text-ok" />
              <div>
                <h3 className="text-lg font-bold">{t9("b.empty.title")}</h3>
                <p className="mt-1">{t9("b.empty.body")}</p>
              </div>
            </div>
          </Card>
        ) : (
          <>
            <Hero data={data} today={today} />
            <CategoryRows categories={data.categories} />
          </>
        )}

        <Card title={t9("b.ask")}>
          <ul className="list-disc space-y-2 pl-5">
            {questions.map((c) => (
              <li key={c}>{t9(`q.${c}` as Parameters<T9>[0])}</li>
            ))}
          </ul>
        </Card>

        {timeline.length > 0 && <Timeline timeline={timeline} today={today} />}
        <p className="text-sm text-ink-2">{t9("b.sources")}</p>
      </div>
    </div>
  );
}
