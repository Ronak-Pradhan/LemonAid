import { CircleCheck, ExternalLink, ImageOff, Link2, Quote, Timer, UserX } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, CATEGORY_ICON, Card, Figure } from "../../../components/ui/index.ts";
import { useLang } from "../../../lib/i18n.tsx";
import { formatCurrency, formatNumber, intlLocale } from "../../../lib/locale.ts";
import { eventText, formatDay, plural } from "../format.ts";
import type { AddressReport } from "../types.ts";

/* The five cards, in the spec's order. Each one is a record block; only repair speed gets the lemon Figure. */

type Step = AddressReport["runLog"][number];
const DEMO_SUFFIX = " - demo data";

const usd = (n: number, lang: string) => formatCurrency(n, lang, 0);

/** Source URLs grouped by site, largest group first. */
const bySite = (urls: string[]) => {
  const groups = new Map<string, string[]>();
  for (const u of urls) groups.set(hostname(u), [...(groups.get(hostname(u)) ?? []), u]);
  return [...groups.entries()].sort((a, b) => b[1].length - a[1].length);
};

const hostname = (u: string) => {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
};

/** Older reports carry only the English site label; newer ones a code too. */
const LEGACY_CODES: Record<string, string> = {
  "NYC address": "address",
  "Building history": "history",
  "HPD nearby violations": "nearby",
  "LemonAid repair records": "repairs",
  "ACRIS deed": "deed",
};
const stepCode = (l: Step) =>
  l.code ??
  LEGACY_CODES[l.site] ??
  (/^Listing/.test(l.site) ? "listing"
    : /^TinEye/.test(l.site) ? "photos"
    : / indexed search$/.test(l.site) ? "discussions"
    : / rental search$/.test(l.site) ? "rentals"
    : /asking rents/i.test(l.site) ? "rent"
    : /quotes|reviews/i.test(l.site) ? "quotes"
    : undefined);
const stepParam = (l: Step) => l.param ?? /^(\S+) (indexed|rental) search$/.exec(l.site)?.[1];
/** Extra String searches that found nothing collapse into one run-log line. */
const isQuietSearch = (l: Step) => l.ok && !!l.empty && ["discussions", "rentals"].includes(stepCode(l) ?? "");
const isDemoStep = (l: Step) => !!l.demo || l.site.endsWith(DEMO_SUFFIX);
/** True when the step behind a card replayed recorded demo data. */
const demoFor = (r: AddressReport, code: string) => r.runLog.some((l) => stepCode(l) === code && isDemoStep(l));

function DemoBadge() {
  const { t } = useLang();
  return <Badge kind="demo">{t("addr.badge.demo")}</Badge>;
}

function Source({ href, children }: { href?: string; children: ReactNode }) {
  if (!href) return <span className="inline-flex min-h-11 items-center font-semibold text-ink-2">{children}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-info underline underline-offset-4">
      {children} <ExternalLink aria-hidden className="size-4 shrink-0" />
    </a>
  );
}

<<<<<<< HEAD
export function RepairSpeedCard({ r }: { r: AddressReport; demo: boolean }) {
  const { t } = useLang();
=======
export function RepairSpeedCard({ r }: { r: AddressReport }) {
  const { lang, t } = useLang();
>>>>>>> origin/main
  const s = r.repairSpeed;
  const city = r.cityRepairStats;

  const confirmed = !s.demo && s.confirmedRepairs > 0;
  const benchmark = city?.violations ?? city?.complaints;

  return (
<<<<<<< HEAD
    <Card tone="record" title={t("addr.speed.title")}>
      {confirmed ? (
        <Figure
          value={`${s.medianDays}`}
          unit={t("addr.days")}
          caption={`Median resident-confirmed repair time across ${s.confirmedRepairs} LemonAid records.`}
        />
      ) : benchmark ? (
        <>
          <Figure
            value={`${benchmark.medianDays}`}
            unit={t("addr.days")}
            caption={city?.violations
              ? `Median HPD violation status duration, across ${benchmark.sampleSize} closed violations.`
              : `Median NYC 311 complaint closure time, across ${benchmark.sampleSize} closed complaints.`}
          />
          <p className="mt-2 text-sm text-ink-2">
            Government records from the last 2 years.
            Closure does not necessarily establish that a resident confirmed a repair.
          </p>
        </>
=======
    <Card tone="record" title={t("addr.speed.title")} action={(s.demo) && <DemoBadge />}>
      {s.confirmedRepairs > 0 ? (
        <Figure value={`${s.medianDays}`} unit={t("addr.days")} caption={plural(t, lang, "addr.speed.caption", s.confirmedRepairs)} />
>>>>>>> origin/main
      ) : (
        <p className="text-ink-2">
          Insufficient repair or government closure records to calculate a reliable duration.
        </p>
      )}

      {city && (
        <div className="mt-3 space-y-2 text-sm">
          {city.complaints && (
            <p>311 median closure: {city.complaints.medianDays} days ({city.complaints.sampleSize} complaints)</p>
          )}
          {city.violations && (
            <p>HPD median status duration: {city.violations.medianDays} days ({city.violations.sampleSize} violations)</p>
          )}
          <p>Historical HPD records: {city.openViolations} open, {city.closedViolations} closed.</p>
          {city.categories.filter(c => c.sampleSize >= 3).map(c => (
            <div key={c.category} className="flex justify-between gap-2">
              <span>{t(`cat.${c.category}`)}</span>
              <span>{c.medianDays} days ({c.sampleSize})</span>
            </div>
          ))}
          <Source href="https://data.cityofnewyork.us/d/erm2-nwe9">NYC 311 records</Source>
          <Source href="https://data.cityofnewyork.us/d/wvxf-dwi5">HPD records</Source>
        </div>
      )}
    </Card>
  );
}

export function ScamCard({ r }: { r: AddressReport }) {
  const { lang, t } = useLang();
  const { reusedPhotoUrls, listerMatchesDeedOwner } = r.scamFlags;
  const listing = r.runLog.some((l) => stepCode(l) === "listing");
  const flags = reusedPhotoUrls.length > 0 || listerMatchesDeedOwner === false;

  // A typed address has no listing to check: say so instead of implying it passed.
  if (!listing && !flags) {
    return (
      <Card title={t("addr.scam.title")}>
        <p className="flex items-start gap-2 text-ink-2">
          <Link2 aria-hidden className="mt-0.5 size-5 shrink-0" /> {t("addr.scam.notChecked")}
        </p>
      </Card>
    );
  }

  return (
    <Card tone={flags ? "alert" : "plain"} title={t("addr.scam.title")} action={(demoFor(r, "listing") || demoFor(r, "photos")) && <DemoBadge />}>
      {!flags && (
        <p className="flex items-start gap-2">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-2" />
          {listerMatchesDeedOwner === null ? t("addr.scam.clearNoDeed") : t("addr.scam.clear")}
        </p>
      )}
      <ul className="space-y-3">
        {reusedPhotoUrls.length > 0 && (
          <li className="flex items-start gap-2">
            <ImageOff aria-hidden className="mt-0.5 size-5 shrink-0 text-alert" />
            <div>
              <p className="font-semibold">{t("addr.scam.reused")}</p>
              <Source href={reusedPhotoUrls[0]}>{plural(t, lang, "addr.scam.foundOn", reusedPhotoUrls.length)}</Source>
            </div>
          </li>
        )}
        {listerMatchesDeedOwner === false && (
          <li className="flex items-start gap-2">
            <UserX aria-hidden className="mt-0.5 size-5 shrink-0 text-alert" />
            <p className="font-semibold">{t("addr.scam.owner")}</p>
          </li>
        )}
      </ul>
      {flags && <p className="mt-3 text-ink-2">{t("addr.scam.hint")}</p>}
    </Card>
  );
}

export function CityRecordsCard({ r }: { r: AddressReport }) {
  const { lang, t } = useLang();
  const weight = (c: AddressReport["city"]["categories"][number]) => c.city.open_violations * 1000 + c.city.complaints_2y;
  const active = r.city.categories.filter((c) => c.city.complaints_2y + c.city.open_violations > 0).sort((a, b) => weight(b) - weight(a));
  const open = r.city.categories.reduce((n, c) => n + c.city.open_violations, 0);
  const complaints = r.city.categories.reduce((n, c) => n + c.city.complaints_2y, 0);
  const latest = r.city.timeline[0];
  return (
<<<<<<< HEAD
    <Card tone="record" title={t("addr.city.title")} action={demo && <Badge kind="demo" />}>
      {cats.length === 0 ? (
        <p>{r.runLog.some(l => l.site === "Building history" && !l.ok)
          ? "City records could not be retrieved. This does not mean the building has no violations."
          : t("addr.city.none")}</p>
=======
    <Card tone="record" title={t("addr.city.title")}>
      {active.length === 0 ? (
        <p>{t("addr.city.none")}</p>
>>>>>>> origin/main
      ) : (
        <>
          <p>
            {t("addr.city.lead")} <strong className="tabular">{formatNumber(open, lang)}</strong> {plural(t, lang, "addr.city.openWord", open)}{" "}
            {t("addr.city.and")} <strong className="tabular">{formatNumber(complaints, lang)}</strong> {plural(t, lang, "addr.city.complaintWord", complaints)}
          </p>
          <p className="mt-1 text-sm text-ink-2">{t("addr.city.scope")}</p>
          <ul className="mt-3 divide-y divide-rule">
            {active.slice(0, 6).map((c) => {
              const Icon = CATEGORY_ICON[c.category];
              return (
                <li key={c.category} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
                  <span className="flex items-center gap-2">
                    <Icon aria-hidden className="size-5 shrink-0 text-ink-2" /> {t(`cat.${c.category}`)}
                  </span>
                  <span className="tabular flex gap-3 text-right">
                    {c.city.open_violations > 0 && <span className="font-semibold text-alert">{plural(t, lang, "addr.city.openShort", c.city.open_violations)}</span>}
                    {c.city.complaints_2y > 0 && <span className="text-ink-2">{plural(t, lang, "addr.city.complaints", c.city.complaints_2y)}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
          {latest && (
            <p className="mt-3 text-sm text-ink-2">
              {t("addr.city.latest")} <span className="whitespace-nowrap">{formatDay(latest.date, lang)}</span>: {eventText(t, latest).main}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

export function RentCard({ r }: { r: AddressReport }) {
  const { lang, t } = useLang();
  return (
<<<<<<< HEAD
    <Card title={lang === "es" ? "Alquileres del edificio" : "Rents in this building"} action={demo && <Badge kind="demo" />}>
      {r.buildingRent ? (
        <section className="space-y-3">
          <h3 className="text-xl font-bold">{r.buildingRent.buildingName || r.building.address}</h3>
          <p className="text-sm text-ink-2">{lang === "es" ? "Anuncios consultados" : "Listings checked"}: {new Date(r.buildingRent.checkedAt).toLocaleString(lang)}</p>
          {[...new Set(r.buildingRent.units.map(u => u.bedrooms))].sort((a,b) => a-b).map(beds => {
            const units = r.buildingRent!.units.filter(u => u.bedrooms === beds);
            const low = Math.min(...units.map(u => u.monthlyUsd));
            const high = Math.max(...units.map(u => u.monthlyUsd));
            return <details key={beds} className="rounded-md border border-rule p-3">
              <summary className="cursor-pointer font-semibold">
                {beds === 0 ? "Studio" : `${beds} ${lang === "es" ? "dorm." : beds === 1 ? "bedroom" : "bedrooms"}`} · {usd(low, lang)}{high !== low ? `–${usd(high, lang)}` : ""}/mo
                <span className="block text-sm font-normal text-ink-2">{units.length} {lang === "es" ? "unidades anunciadas" : "advertised units"}</span>
              </summary>
              <ul className="mt-2 divide-y divide-rule text-sm">
                {units.map(u => <li key={u.unit} className="py-2">
                  <strong>#{u.unit} · {usd(u.monthlyUsd, lang)}/mo</strong>
                  {u.bathrooms !== null && <span> · {u.bathrooms} bath</span>}
                  {u.squareFeet !== null && <span> · {u.squareFeet} ft²</span>}
                  {u.netEffectiveUsd !== null && <p>Net effective: {usd(u.netEffectiveUsd, lang)}/mo</p>}
                </li>)}
              </ul>
            </details>;
          })}
          <Source href={r.buildingRent.sourceUrl}>{lang === "es" ? "Ver disponibilidad" : "Check listing availability"}</Source>
          <p className="text-sm text-ink-2">{lang === "es" ? "Precios anunciados; sujetos a cambios." : "Asking rents only, not signed leases. Missing apartment types may be unavailable or unlisted."}</p>
        </section>
      ) : <p className="text-ink-2">{lang === "es" ? "No se pudieron obtener precios por unidad." : "No exact-building unit prices could be retrieved."}</p>}
      <h3 className="mt-5 border-t border-rule pt-4 font-semibold">{lang === "es" ? "Comparación del código postal (todos los tamaños)" : "ZIP-code comparison (all apartment sizes)"}</h3>
      {r.rent && r.rent.sampleSize < 5 && (
        <p className="mb-2 text-sm text-ink-2">
          Limited sample. This is not a reliable neighborhood rent estimate.
        </p>
      )}
=======
    <Card title={t("addr.rent.title")} action={(demoFor(r, "rent")) && <DemoBadge />}>
>>>>>>> origin/main
      {r.rent ? (
        <>
          <p className="tabular text-3xl font-extrabold">
            {usd(r.rent.medianUsd, lang)} <span className="text-lg font-semibold text-ink-2">{t("addr.rent.month")}</span>
          </p>
          <p className="mt-1 text-ink-2">{plural(t, lang, "addr.rent.sample", r.rent.sampleSize)}</p>
          {r.rent.sampleSize < 5 && <p className="mt-1 text-ink-2">{t("addr.rent.limited")}</p>}
          {r.rent.sources.length > 0 && (
            <div className="mt-1 flex flex-wrap gap-x-4">
              {bySite(r.rent.sources).slice(0, 3).map(([site, urls]) => (
                <Source key={site} href={urls[0]}>
                  {urls.length > 1 ? plural(t, lang, "addr.rent.onSite", urls.length).replace("{site}", site) : site}
                </Source>
              ))}
            </div>
          )}
        </>
      ) : (
        <p className="text-ink-2">{t("addr.rent.none")}</p>
      )}
      {!!r.additionalRentals?.length && (
        <section className="mt-4 space-y-3 border-t border-rule pt-4">
          <h4 className="font-semibold">{t("addr.rent.more")}</h4>
          {r.additionalRentals.slice(0, 6).map((item) => (
            <div key={item.source}>
              <p className="tabular font-semibold">
                {usd(item.monthlyUsd, lang)} {t("addr.rent.perMonth")}
              </p>
              <p>{item.address}</p>
              <Source href={item.source}>{hostname(item.source)}</Source>
            </div>
          ))}
        </section>
      )}
    </Card>
  );
}

export function QuotesCard({ r }: { r: AddressReport }) {
  const { t } = useLang();
  // A search summary that repeats a quote already shown adds nothing.
  const discussions = (r.discussions ?? []).filter((d) => {
    const head = d.summary.replace(/(…|\.\.\.)$/, "").trim().slice(0, 40).toLowerCase();
    return !r.quotes.some((q) => q.text.toLowerCase().includes(head));
  });
  return (
    <Card title={t("addr.quotes.title")} action={(demoFor(r, "quotes")) && <DemoBadge />}>
      {r.quotes.length === 0 ? (
<<<<<<< HEAD
        <p className="text-ink-2">{r.discussions?.length ? "Individual review excerpts could not be retrieved; indexed information is shown below." : t("addr.quotes.none")}</p>
=======
        discussions.length === 0 && <p className="text-ink-2">{t("addr.quotes.none")}</p>
>>>>>>> origin/main
      ) : (
        <ul className="space-y-4">
          {r.quotes.slice(0, 3).map((q) => (
            <li key={q.sourceUrl + q.text} className="flex gap-3">
              <Quote aria-hidden className="mt-1 size-5 shrink-0 text-ink-2" />
              <div>
                <blockquote className="text-lg">{q.text}</blockquote>
                <Source href={q.sourceUrl || undefined}>{q.site}</Source>
              </div>
            </li>
          ))}
        </ul>
      )}
      {discussions.length > 0 && (
        <section className={r.quotes.length ? "mt-4 space-y-3 border-t border-rule pt-4" : "space-y-3"}>
          <h4 className="font-semibold">{t("addr.quotes.discussions")}</h4>
          <p className="text-ink-2">{t("addr.quotes.discussionsNote")}</p>
          {discussions.map((d) => (
            <div key={d.sourceUrl} className="space-y-1">
              <p className="font-semibold">{d.title}</p>
              <p>{d.summary}</p>
              <Source href={d.sourceUrl}>{d.site}</Source>
            </div>
          ))}
        </section>
      )}
      {r.quotes.length > 0 && <p className="mt-2 text-sm text-ink-2">{t("addr.quotes.note")}</p>}
    </Card>
  );
}

function stepLabel(t: (k: string) => string, l: Step) {
  const code = stepCode(l);
  const key = code ? `addr.step.${code}` : "";
  const label = key ? t(key) : key;
  if (key && label !== key) return label.replace("{site}", stepParam(l) ?? "");
  return l.site.endsWith(DEMO_SUFFIX) ? l.site.slice(0, -DEMO_SUFFIX.length) : l.site;
}

export function RunLog({ r }: { r: AddressReport }) {
  const { lang, t } = useLang();
  if (r.runLog.length === 0) return null;
  const secs = new Intl.NumberFormat(intlLocale(lang), { style: "unit", unit: "second", unitDisplay: "short", minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const time = (ms: number) => (ms < 100 ? t("addr.runlog.instant") : secs.format(ms / 1000));
  // A live source that failed but whose recorded fallback filled the card is shown as the fallback only.
  const cardFilled: Record<string, boolean> = { quotes: r.quotes.length > 0 || !!r.discussions?.length, rent: !!r.rent };
  const filledLater = (l: Step, i: number) =>
    (!l.ok || !!l.empty) &&
    (cardFilled[stepCode(l) ?? ""] || r.runLog.some((o, j) => j !== i && o.ok && !o.empty && stepCode(o) && stepCode(o) === stepCode(l)));
  const rows = r.runLog.filter((l, i) => !isQuietSearch(l) && !filledLater(l, i));
  const quiet = r.runLog.filter(isQuietSearch);
  return (
    <details open className="rounded-[var(--radius-control)] border border-rule bg-sheet px-4 py-2">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
        <Timer aria-hidden className="size-5" /> {t("addr.runlog")}
      </summary>
<<<<<<< HEAD
      <ul className="tabular pb-2 text-sm">
        {r.runLog.map((l) => (
          <li key={l.site} className="flex justify-between gap-3 py-1">
            <span>{l.site}</span>
            <span className={l.empty ? "text-ink-2" : l.ok ? "text-ok" : "text-alert"}>
              {(l.ms / 1000).toFixed(1)} s, {l.reason ?? (l.empty ? "No results" : l.ok ? t("addr.runlog.ok") : t("addr.runlog.fail"))}
=======
      <ul className="tabular divide-y divide-rule pb-2">
        {rows.map((l, i) => (
          <li key={`${l.site}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2">
            <span className="flex flex-wrap items-center gap-2">
              {stepLabel(t, l)}
              {isDemoStep(l) && <DemoBadge />}
            </span>
            <span className={`whitespace-nowrap ${l.empty ? "text-ink-2" : l.ok ? "text-ok" : "text-alert"}`}>
              {time(l.ms)}, {l.empty ? t("addr.runlog.empty") : l.ok ? t("addr.runlog.ok") : t("addr.runlog.fail")}
>>>>>>> origin/main
            </span>
          </li>
        ))}
        {quiet.length > 0 && (
          <li className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2">
            <span>
              {plural(t, lang, "addr.runlog.quiet", quiet.length)}
              <span className="block text-sm text-ink-2">{[...new Set(quiet.map((l) => stepParam(l) ?? l.site))].join(", ")}</span>
            </span>
            <span className="whitespace-nowrap text-ink-2">{time(Math.max(...quiet.map((l) => l.ms)))}</span>
          </li>
        )}
      </ul>
    </details>
  );
}
