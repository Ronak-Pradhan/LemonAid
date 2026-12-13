import { CircleCheck, MessageSquareText } from "lucide-react";
import { useState } from "react";
import type { BuildingResponse, Category, CategoryHistory, TimelineEvent } from "../../../shared/contract.ts";
import { Button, CATEGORY_ICON, Card, Figure, cx } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { formatNumber, intlLocale } from "../../lib/locale.ts";
import { eventText, formatDay, plural, prettyAddress } from "../address/format.ts";
import BuildingMap from "./BuildingMap";
import { todayInNyc } from "./ui";

type T = (key: string) => string;

const MONTHS = 36;
// City-record shades, light to dark (tokens only).
const SHADES = ["bg-rule/60", "bg-rule-strong", "bg-ink-2", "bg-ink"];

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
const catLabel = (t: T, c: Category) => t(`cat.${c}`);

function Hero({ data, today }: { data: BuildingResponse; today: string }) {
  const { lang, t } = useLang();
  const active = data.categories.filter((c) => total(c) > 0).sort((a, b) => total(b) - total(a));
  const seasonStart = heatSeasonStart(today);
  const heatThisSeason = data.timeline.filter((e) => e.source === "311" && e.category === "heat_hot_water" && e.date >= seasonStart).length;

  let category: Category;
  let number: number;
  let caption: string;
  if (heatThisSeason > 0) {
    category = "heat_hot_water";
    number = heatThisSeason;
    caption = plural(t, lang, "bld.hero.heat", number).replace("{date}", formatDay(seasonStart, lang, "long"));
  } else if (active.length > 0) {
    const top = active[0];
    category = top.category;
    const useComplaints = top.city.complaints_2y >= top.city.open_violations;
    number = useComplaints ? top.city.complaints_2y : top.city.open_violations;
    caption = plural(t, lang, useComplaints ? "bld.hero.complaints" : "bld.hero.open", number).replace("{cat}", catLabel(t, category).toLowerCase());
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
  const stripTotal = values.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...values);
  const peak = months[values.indexOf(Math.max(...values))];
  const shade = (v: number) => SHADES[v === 0 ? 0 : Math.min(3, 1 + Math.floor((v / max) * 2.999))];
  const monthName = (m: { year: number; month: number }) => new Intl.DateTimeFormat(intlLocale(lang), { month: "long", year: "numeric" }).format(new Date(m.year, m.month, 15));
  const Icon = CATEGORY_ICON[category];

  return (
    <section aria-labelledby="record-number" className="space-y-6">
      <div>
        <p className="flex items-center gap-2 font-semibold text-ink-2">
          <Icon aria-hidden className="size-5" /> {t("bld.hero.lead")}
        </p>
        <Figure className="mt-2" value={<span id="record-number">{formatNumber(number, lang)}</span>} caption={caption} />
      </div>

      {/* Only draw the strip when the last 3 years have records for this problem (older open violations do not). */}
      {stripTotal > 0 && (
        <figure className="space-y-2">
          <figcaption className="font-semibold">{t("bld.strip.title").replace("{cat}", catLabel(t, category))}</figcaption>
          <div
            role="img"
            aria-label={`${plural(t, lang, "bld.strip.records", stripTotal)} ${t("bld.strip.peak").replace("{month}", monthName(peak))}`}
            className="grid h-24 grid-cols-[repeat(36,minmax(0,1fr))] items-end gap-px"
          >
            {months.map((m, i) => (
              <div key={m.key} className="relative flex h-full flex-col justify-end" title={`${monthName(m)}: ${values[i]}`}>
                {tenantMonths.has(m.key) && <span className="absolute -top-1 left-1/2 size-2.5 -translate-x-1/2 rounded-full bg-info ring-2 ring-sheet" />}
                <div className={cx("rounded-[2px]", shade(values[i]))} style={{ height: `${values[i] ? 20 + (values[i] / max) * 80 : 8}%` }} />
              </div>
            ))}
          </div>
          <div aria-hidden className="grid grid-cols-[repeat(36,minmax(0,1fr))] text-sm text-ink-2">
            {months.map((m) => (
              <span key={m.key} className="whitespace-nowrap">
                {m.month === 0 ? m.year : ""}
              </span>
            ))}
          </div>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-[2px] bg-ink" /> {t("bld.strip.more")}
            </span>
            <span className="flex items-center gap-1.5">
              <span className="inline-block size-3 rounded-[2px] bg-rule-strong" /> {t("bld.strip.fewer")}
            </span>
            {tenantMonths.size > 0 && (
              <span className="flex items-center gap-1.5">
                <span className="inline-block size-2.5 rounded-full bg-info" /> {t("bld.strip.tenant")}
              </span>
            )}
          </p>
        </figure>
      )}
    </section>
  );
}

function CategoryRows({ categories }: { categories: CategoryHistory[] }) {
  const { lang, t } = useLang();
  const active = categories.filter((c) => total(c) > 0).sort((a, b) => total(b) - total(a));
  const max = Math.max(1, ...active.map((c) => c.city.complaints_2y + c.city.open_violations));
  return (
    <Card title={t("bld.byProblem")}>
      <p className="-mt-2 text-sm text-ink-2">{t("addr.city.scope")}</p>
      <ul className="mt-2 divide-y divide-rule">
        {active.map((c) => {
          const Icon = CATEGORY_ICON[c.category];
          return (
            <li key={c.category} className="py-3">
              <div className="flex items-center gap-2 font-semibold">
                <Icon aria-hidden className="size-5 shrink-0" /> {catLabel(t, c.category)}
              </div>
              <div className="mt-2 h-2 rounded-full bg-paper">
                <div className="h-2 rounded-full bg-ink" style={{ width: `${((c.city.complaints_2y + c.city.open_violations) / max) * 100}%` }} />
              </div>
              <p className="tabular mt-2 flex flex-wrap gap-x-4 gap-y-1">
                <span>{plural(t, lang, "addr.city.complaints", c.city.complaints_2y)}</span>
                {c.city.open_violations > 0 && <span className="font-semibold text-alert">{plural(t, lang, "bld.openViolations", c.city.open_violations)}</span>}
                {c.tenant_reports.count > 0 && <span className="font-semibold text-info">{plural(t, lang, "bld.tenantReports", c.tenant_reports.count)}</span>}
              </p>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function Timeline({ timeline, today }: { timeline: TimelineEvent[]; today: string }) {
  const { lang, t } = useLang();
  const [visible, setVisible] = useState(12);
  const more = Math.min(40, timeline.length - visible);
  return (
    <Card tone="record" title={t("bld.history")}>
      <p className="-mt-2 text-ink-2">{plural(t, lang, "bld.historyCount", timeline.length)}</p>
      <ol className="mt-3 divide-y divide-rule">
        {timeline.slice(0, visible).map((e, i) => {
          const tenant = e.source === "tenant";
          const Icon = CATEGORY_ICON[e.category];
          const text = eventText(t, e);
          return (
            <li key={i} className={cx("grid gap-x-4 py-2.5 sm:grid-cols-[auto_minmax(0,1fr)]", tenant && "-mx-2 rounded-[var(--radius-control)] bg-info-tint px-2")}>
              <time dateTime={e.date} className="tabular whitespace-nowrap text-sm text-ink-2 sm:w-[6.75rem] sm:text-base">
                {formatDay(e.date, lang)}
              </time>
              <span>
                <span className={cx("flex flex-wrap items-center gap-1.5 font-semibold", tenant && "text-info")}>
                  <Icon aria-hidden className="size-4 shrink-0" />
                  {t(`bld.source.${e.source}`)}
                  {tenant && e.date === today && <span className="rounded-[var(--radius-pill)] bg-ink px-2 text-sm text-white">{t("bld.new")}</span>}
                </span>
                <span className="block break-words">{text.main}</span>
                {text.cityText && (
                  <span className="block break-words text-sm text-ink-2">
                    {t("event.cityWording")} <span lang="en">{text.cityText}</span>
                  </span>
                )}
              </span>
            </li>
          );
        })}
      </ol>
      {more > 0 && (
        <Button variant="secondary" className="mt-3" onClick={() => setVisible(visible + 40)}>
          {plural(t, lang, "bld.showMore", more)}
        </Button>
      )}
    </Card>
  );
}

export default function BuildingRecord({ data }: { data: BuildingResponse }) {
  const { lang, t } = useLang();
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
  const questions = active.length ? active.slice(0, 4).map((c) => c.category) : (["heat_hot_water", "mold_leak", "pests"] as Category[]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:items-start lg:gap-10">
      <div className="space-y-5 lg:sticky lg:top-6">
        <header>
          <h2 className="text-3xl font-bold">{prettyAddress(building.address)}</h2>
          <p className="tabular mt-1 text-ink-2">{t("bld.lot").replace("{borough}", building.borough).replace("{bbl}", building.bbl)}</p>
        </header>
        <BuildingMap lat={building.lat} lon={building.lon} address={building.address} />
        {tenantCount > 0 && (
          <p className="flex gap-3 rounded-[var(--radius-surface)] border border-info/40 bg-info-tint p-4">
            <MessageSquareText aria-hidden className="mt-0.5 size-5 shrink-0 text-info" />
            <span>
              {plural(t, lang, "bld.tenantNote", tenantCount).replace("{city}", plural(t, lang, "bld.cityRecords", cityCount))}
            </span>
          </p>
        )}
      </div>

      <div className="space-y-6">
        {active.length === 0 ? (
          <Card tone="ok">
            <div className="flex gap-3">
              <CircleCheck aria-hidden className="size-6 shrink-0 text-ok" />
              <div>
                <h3 className="text-lg font-bold">{t("bld.clean.title")}</h3>
                <p className="mt-1">{t("bld.clean.body")}</p>
              </div>
            </div>
          </Card>
        ) : (
          <>
            <Hero data={data} today={today} />
            <CategoryRows categories={data.categories} />
          </>
        )}

        <Card title={t("bld.ask")}>
          <ul className="list-disc space-y-2 pl-5">
            {questions.map((c) => (
              <li key={c}>{t(`bld.q.${c}`)}</li>
            ))}
          </ul>
        </Card>

        {timeline.length > 0 && <Timeline timeline={timeline} today={today} />}
      </div>
    </div>
  );
}
