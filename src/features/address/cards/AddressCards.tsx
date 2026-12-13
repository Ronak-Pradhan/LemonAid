import { CircleCheck, CircleHelp, ExternalLink, Link2, Quote, Timer, UserX } from "lucide-react";
import type { ReactNode } from "react";
import { CATEGORY_ICON, Card, Figure } from "../../../components/ui/index.ts";
import { useLang } from "../../../lib/i18n.tsx";
import { formatCurrency, formatNumber, intlLocale } from "../../../lib/locale.ts";
import { eventText, formatDay, plural, prettyAddress } from "../format.ts";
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
  "Exact building availability": "buildingRent",
  "Openigloo / Reddit / Facebook search": "reviewSearch",
  "Building reputation": "quotes",
};
const stepCode = (l: Step) =>
  l.code ??
  LEGACY_CODES[l.site] ??
  (/^Listing/.test(l.site) ? "listing"
    : / indexed search$/.test(l.site) ? "discussions"
    : / rental search$/.test(l.site) ? "rentals"
    : /asking rents/i.test(l.site) ? "rent"
    : /quotes|reviews/i.test(l.site) ? "quotes"
    : undefined);
const stepParam = (l: Step) => l.param ?? /^(\S+) (indexed|rental) search$/.exec(l.site)?.[1];
/** Extra String searches that found nothing collapse into one run-log line. */
const isQuietSearch = (l: Step) => l.ok && !!l.empty && ["discussions", "rentals"].includes(stepCode(l) ?? "");
/** A saved copy replayed instead of a live fetch (no String key, or the live source failed). */
const isSavedStep = (l: Step) => !!l.demo || l.site.endsWith(DEMO_SUFFIX);
/** The saved-copy step behind a card, if the card shows saved data. */
const savedFor = (r: AddressReport, code: string) => r.runLog.find((l) => stepCode(l) === code && isSavedStep(l));

/**
  Where a card's saved data came from, in small grey text. Saved data is never shown
  as freshly fetched, and it gets an honest source line instead of an alarm badge.
*/
function SavedNote({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-sm text-ink-2">{children}</p>;
}

function Source({ href, children }: { href?: string; children: ReactNode }) {
  if (!href) return <span className="inline-flex min-h-11 items-center font-semibold text-ink-2">{children}</span>;
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-info underline underline-offset-4">
      {children} <ExternalLink aria-hidden className="size-4 shrink-0" />
    </a>
  );
}

export function RepairSpeedCard({ r }: { r: AddressReport }) {
  const { lang, t } = useLang();
  const repair = r.repairSpeed;
  const city = r.cityRepairStats;
  const confirmed = !repair.demo && repair.confirmedRepairs > 0;
  const categories = city?.categories.filter((c) => c.sampleSize >= 3) ?? [];

  return (
    <Card tone="record" title={t("addr.history.title")}>
      {confirmed && (
        <Figure
          value={`${repair.medianDays}`}
          unit={t("addr.days")}
          caption={plural(t, lang, "addr.speed.caption", repair.confirmedRepairs)}
        />
      )}

      {!confirmed && !city?.complaints && !city?.violations && <p className="text-ink-2">{t("addr.history.none")}</p>}

      {city && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            {city.complaints && (
              <div>
                <p className="text-sm text-ink-2">{t("addr.history.complaints")}</p>
                <p className="text-2xl font-bold tabular">
                  {formatNumber(city.complaints.medianDays, lang)} {t("addr.days")}
                </p>
                <p className="text-sm text-ink-2">{plural(t, lang, "addr.history.complaintCount", city.complaints.sampleSize)}</p>
              </div>
            )}
            {city.violations && (
              <div>
                <p className="text-sm text-ink-2">{t("addr.history.violations")}</p>
                <p className="text-2xl font-bold tabular">
                  {formatNumber(city.violations.medianDays, lang)} {t("addr.days")}
                </p>
                <p className="text-sm text-ink-2">{plural(t, lang, "addr.history.violationCount", city.violations.sampleSize)}</p>
              </div>
            )}
          </div>

          <p className="text-sm text-ink-2">{t("addr.history.note")}</p>

          <div className="border-t border-rule pt-3">
            <p className="font-semibold">{t("addr.history.hpd")}</p>
            <div className="flex justify-between text-sm">
              <span className="text-alert">{plural(t, lang, "addr.city.openShort", city.openViolations)}</span>
              <span className="text-ok">{plural(t, lang, "addr.history.closed", city.closedViolations)}</span>
            </div>
          </div>

          {categories.length > 0 && (
            <div className="space-y-2 border-t border-rule pt-3">
              <p className="font-semibold">{t("addr.history.byCategory")}</p>
              {categories.map((c) => (
                <div key={c.category} className="flex justify-between gap-2 text-sm">
                  <span>{t(`cat.${c.category}`)}</span>
                  <span className="tabular">
                    {formatNumber(c.medianDays, lang)} {t("addr.days")} ({formatNumber(c.sampleSize, lang)})
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-x-4">
            <Source href="https://data.cityofnewyork.us/d/erm2-nwe9">NYC 311</Source>
            <Source href="https://data.cityofnewyork.us/d/wvxf-dwi5">HPD</Source>
          </div>
        </div>
      )}
    </Card>
  );
}

export function ScamCard({ r }: { r: AddressReport }) {
  const { t } = useLang();
  const { listerMatchesDeedOwner } = r.scamFlags;
  const listing = r.runLog.some((l) => stepCode(l) === "listing");
  const flag = listerMatchesDeedOwner === false;

  // A typed address has no listing to check: say so instead of implying it passed.
  if (!listing && !flag) {
    return (
      <Card title={t("addr.scam.title")}>
        <p className="flex items-start gap-2 text-ink-2">
          <Link2 aria-hidden className="mt-0.5 size-5 shrink-0" /> {t("addr.scam.notChecked")}
        </p>
      </Card>
    );
  }

  const sample = savedFor(r, "listing");
  return (
    <Card tone={flag ? "alert" : "plain"} title={t("addr.scam.title")}>
      {flag ? (
        <>
          <p className="flex items-start gap-2 font-semibold">
            <UserX aria-hidden className="mt-0.5 size-5 shrink-0 text-alert" /> {t("addr.scam.owner")}
          </p>
          <p className="mt-3 text-ink-2">{t("addr.scam.hint")}</p>
        </>
      ) : listerMatchesDeedOwner === null ? (
        <p className="flex items-start gap-2 text-ink-2">
          <CircleHelp aria-hidden className="mt-0.5 size-5 shrink-0" /> {t("addr.scam.noDeed")}
        </p>
      ) : (
        <p className="flex items-start gap-2">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-2" /> {t("addr.scam.clear")}
        </p>
      )}
      {sample && <SavedNote>{t("addr.saved.listing")}</SavedNote>}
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
    <Card tone="record" title={t("addr.city.title")}>
      {active.length === 0 ? (
        <p>{r.runLog.some((l) => stepCode(l) === "history" && !l.ok) ? t("addr.city.failed") : t("addr.city.none")}</p>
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
  const mo = (n: number) => t("addr.rent.amountMo").replace("{amount}", usd(n, lang));
  const building = r.buildingRent;
  return (
    <Card title={t("addr.rent.building")}>
      {building ? (
        <section className="space-y-3">
          <h3 className="text-xl font-bold">{building.buildingName || prettyAddress(r.building.address)}</h3>
          <p className="text-sm text-ink-2">{t("addr.rent.checked").replace("{date}", formatDay(building.checkedAt, lang))}</p>
          {[...new Set(building.units.map((u) => u.bedrooms))].sort((a, b) => a - b).map((beds) => {
            const units = building.units.filter((u) => u.bedrooms === beds);
            const low = Math.min(...units.map((u) => u.monthlyUsd));
            const high = Math.max(...units.map((u) => u.monthlyUsd));
            return (
              <details key={beds} className="rounded-[var(--radius-control)] border border-rule">
                <summary className="flex min-h-11 cursor-pointer flex-col justify-center px-3 py-2 font-semibold">
                  <span>
                    {beds === 0 ? t("addr.rent.studio") : plural(t, lang, "addr.rent.beds", beds)} ·{" "}
                    <span className="tabular whitespace-nowrap">{high !== low ? `${usd(low, lang)}–${mo(high)}` : mo(low)}</span>
                  </span>
                  <span className="text-sm font-normal text-ink-2">{plural(t, lang, "addr.rent.units", units.length)}</span>
                </summary>
                <ul className="mx-3 mb-2 divide-y divide-rule text-sm">
                  {units.map((u) => (
                    <li key={u.unit} className="py-2">
                      <strong className="tabular">#{u.unit} · {mo(u.monthlyUsd)}</strong>
                      {u.bathrooms !== null && <span> · {plural(t, lang, "addr.rent.bath", u.bathrooms)}</span>}
                      {u.squareFeet !== null && <span className="tabular"> · {formatNumber(u.squareFeet, lang)} ft²</span>}
                      {u.netEffectiveUsd !== null && <p className="tabular">{t("addr.rent.netEffective").replace("{amount}", usd(u.netEffectiveUsd, lang))}</p>}
                    </li>
                  ))}
                </ul>
              </details>
            );
          })}
          <Source href={building.sourceUrl}>{t("addr.rent.availability")}</Source>
          <p className="text-sm text-ink-2">{t("addr.rent.askingNote")}</p>
        </section>
      ) : (
        <p className="text-ink-2">{t("addr.rent.noBuilding")}</p>
      )}
      <h3 className="mt-5 border-t border-rule pt-4 font-semibold">{t("addr.rent.zip")}</h3>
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
          {savedFor(r, "rent") && <SavedNote>{t("addr.saved.rent")}</SavedNote>}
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
  const { lang, t } = useLang();
  // A search summary that repeats a quote already shown adds nothing.
  const discussions = (r.discussions ?? []).filter((d) => {
    const head = d.summary.replace(/(…|\.\.\.)$/, "").trim().slice(0, 40).toLowerCase();
    return !r.quotes.some((q) => q.text.toLowerCase().includes(head));
  });
  // Recorded quotes say where and when they were saved, e.g. "Saved from openigloo.com on Dec 13, 2026".
  const saved = savedFor(r, "quotes");
  const sites = [...new Set(r.quotes.map((q) => (q.sourceUrl ? hostname(q.sourceUrl) : q.site)))].join(", ");
  const savedFrom = (saved?.savedAt ? t("addr.saved.from").replace("{date}", formatDay(saved.savedAt, lang)) : t("addr.saved.fromNoDate")).replace("{site}", sites);
  return (
    <Card title={t("addr.quotes.title")}>
      {r.quotes.length === 0 ? (
        discussions.length === 0 && <p className="text-ink-2">{t("addr.quotes.none")}</p>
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
      {saved && r.quotes.length > 0 && <SavedNote>{savedFrom}</SavedNote>}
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

/** The server's English failure reasons, in the reader's language (unknown ones stay as sent). */
const REASONS: Record<string, string> = { "String credits unavailable": "addr.runlog.credits", "Request budget reached": "addr.runlog.budget" };
const reasonText = (t: (k: string) => string, reason?: string) => (reason && REASONS[reason] ? t(REASONS[reason]) : reason);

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
      <ul className="tabular divide-y divide-rule pb-2">
        {rows.map((l, i) => (
          <li key={`${l.site}-${i}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-2">
            <span>{stepLabel(t, l)}</span>
            {isSavedStep(l) ? (
              // A replayed copy has no real fetch time: say what it is instead.
              <span className="whitespace-nowrap text-ink-2">{t(stepCode(l) === "listing" ? "addr.runlog.sample" : "addr.runlog.saved")}</span>
            ) : (
              <span className={`whitespace-nowrap ${l.empty ? "text-ink-2" : l.ok ? "text-ok" : "text-alert"}`}>
                {time(l.ms)}, {reasonText(t, l.reason) ?? (l.empty ? t("addr.runlog.empty") : l.ok ? t("addr.runlog.ok") : t("addr.runlog.fail"))}
              </span>
            )}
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
