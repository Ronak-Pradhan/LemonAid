import { CircleCheck, ExternalLink, ImageOff, Quote, Timer, UserX } from "lucide-react";
import type { ReactNode } from "react";
import { Badge, CATEGORY_ICON, Card, Figure } from "../../../components/ui/index.ts";
import { useLang } from "../../../lib/i18n.tsx";
import type { AddressReport } from "../types.ts";

/* The five cards, in the spec's order. Each one is a record block; only repair speed gets the lemon Figure. */

const usd = (n: number, lang: string) => new Intl.NumberFormat(`${lang}-US`, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);

function Source({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-info underline underline-offset-4">
      {children} <ExternalLink aria-hidden className="size-4" />
    </a>
  );
}

export function RepairSpeedCard({ r }: { r: AddressReport; demo: boolean }) {
  const { t } = useLang();
  const s = r.repairSpeed;
  const city = r.cityRepairStats;

  const confirmed = !s.demo && s.confirmedRepairs > 0;
  const benchmark = city?.violations ?? city?.complaints;

  return (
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

export function ScamCard({ r, demo }: { r: AddressReport; demo: boolean }) {
  const { t } = useLang();
  const { reusedPhotoUrls, listerMatchesDeedOwner } = r.scamFlags;
  const flags = reusedPhotoUrls.length > 0 || listerMatchesDeedOwner === false;
  return (
    <Card tone={flags ? "alert" : "plain"} title={t("addr.scam.title")} action={demo && <Badge kind="demo" />}>
      {!flags && (
        <p className="flex items-start gap-2">
          <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-2" /> {listerMatchesDeedOwner === null
            ? "No flags detected. Ownership verification unavailable or not performed."
            : "No flags detected by the available checks."}
        </p>
      )}
      <ul className="space-y-3">
        {reusedPhotoUrls.length > 0 && (
          <li className="flex items-start gap-2">
            <ImageOff aria-hidden className="mt-0.5 size-5 shrink-0 text-alert" />
            <div>
              <p className="font-semibold">
                {t("addr.scam.reused")} ({reusedPhotoUrls.length})
              </p>
              {reusedPhotoUrls.slice(0, 2).map((u) => (
                <Source key={u} href={u}>{new URL(u).hostname}</Source>
              ))}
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
      {flags && <p className="mt-3 text-sm text-ink-2">{t("addr.scam.hint")}</p>}
    </Card>
  );
}

export function CityRecordsCard({ r, demo }: { r: AddressReport; demo: boolean }) {
  const { lang, t } = useLang();
  const cats = [...r.city.categories].sort((a, b) => b.city.complaints_2y - a.city.complaints_2y).slice(0, 4);
  const open = r.city.categories.reduce((n, c) => n + c.city.open_violations, 0);
  return (
    <Card tone="record" title={t("addr.city.title")} action={demo && <Badge kind="demo" />}>
      {cats.length === 0 ? (
        <p>{r.runLog.some(l => l.site === "Building history" && !l.ok)
          ? "City records could not be retrieved. This does not mean the building has no violations."
          : t("addr.city.none")}</p>
      ) : (
        <>
          <p className="mb-3">
            {t("addr.city.lead")} <strong className="tabular">{open}</strong> {t("addr.city.open")}
          </p>
          <ul className="divide-y divide-rule">
            {cats.map((c) => {
              const Icon = CATEGORY_ICON[c.category];
              return (
                <li key={c.category} className="flex items-center justify-between gap-3 py-2">
                  <span className="flex items-center gap-2">
                    <Icon aria-hidden className="size-5 shrink-0 text-ink-2" /> {t(`cat.${c.category}`)}
                  </span>
                  <span className="tabular text-right text-sm text-ink-2">
                    <strong className="text-base text-ink">{c.city.complaints_2y}</strong> {t("addr.city.complaints")}
                  </span>
                </li>
              );
            })}
          </ul>
          {r.city.timeline[0] && (
            <p className="mt-3 text-sm text-ink-2">
              {t("addr.city.latest")} {new Intl.DateTimeFormat(lang, { dateStyle: "medium" }).format(new Date(r.city.timeline[0].date))}: {r.city.timeline[0].text}
            </p>
          )}
        </>
      )}
    </Card>
  );
}

export function RentCard({ r, demo }: { r: AddressReport; demo: boolean }) {
  const { lang, t } = useLang();
  return (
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
      {r.rent ? (
        <>
          <p className="tabular text-3xl font-extrabold">
            {usd(r.rent.medianUsd, lang)} <span className="text-lg font-semibold text-ink-2">{t("addr.rent.month")}</span>
          </p>
          <p className="mt-1 text-ink-2">
            {t("addr.rent.sample")} {r.rent.sampleSize} {t("addr.rent.listings")}
          </p>
          <div className="mt-1 flex flex-wrap gap-x-4">
            {r.rent.sources.slice(0, 3).map((s) => (
              <Source key={s} href={s}>{new URL(s).hostname}</Source>
            ))}
          </div>
        </>
      ) : (
        <p className="text-ink-2">{t("addr.rent.none")}</p>
      )}
      {!!r.additionalRentals?.length && (
        <section className="mt-4 space-y-3 border-t border-rule pt-4">
          <h3 className="font-semibold">Additional asking rents</h3>
          {r.additionalRentals.slice(0, 6).map(item => (
            <div key={item.source}>
              <p className="font-semibold">{usd(item.monthlyUsd, lang)}/month</p>
              <p className="text-sm">{item.address}</p>
              <Source href={item.source}>{new URL(item.source).hostname}</Source>
            </div>
          ))}
        </section>
      )}
    </Card>
  );
}

export function QuotesCard({ r, demo }: { r: AddressReport; demo: boolean }) {
  const { t } = useLang();
  return (
    <Card title={t("addr.quotes.title")} action={demo && <Badge kind="demo" />}>
      {r.quotes.length === 0 ? (
        <p className="text-ink-2">{r.discussions?.length ? "Individual review excerpts could not be retrieved; indexed information is shown below." : t("addr.quotes.none")}</p>
      ) : (
        <ul className="space-y-4">
          {r.quotes.slice(0, 3).map((q) => (
            <li key={q.sourceUrl + q.text} className="flex gap-3">
              <Quote aria-hidden className="mt-1 size-5 shrink-0 text-ink-2" />
              <div>
                <blockquote className="text-lg">{q.text}</blockquote>
                <Source href={q.sourceUrl}>{q.site}</Source>
              </div>
            </li>
          ))}
        </ul>
      )}
      {!!r.discussions?.length && (
        <section className="mt-4 space-y-3 border-t border-rule pt-4">
          <h3 className="font-semibold">Indexed public discussions</h3>
          <p className="text-sm text-ink-2">
            Search summaries, not independently verified tenant reviews.
          </p>
          {r.discussions.map(d => (
            <div key={d.sourceUrl} className="space-y-1">
              <p className="font-semibold">{d.title}</p>
              <p>{d.summary}</p>
              <Source href={d.sourceUrl}>{d.site}</Source>
            </div>
          ))}
        </section>
      )}
      <p className="mt-2 text-sm text-ink-2">{t("addr.quotes.note")}</p>
    </Card>
  );
}

export function RunLog({ r }: { r: AddressReport }) {
  const { t } = useLang();
  if (r.runLog.length === 0) return null;
  return (
    <details open className="rounded-[var(--radius-control)] border border-rule bg-sheet px-4 py-2">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
        <Timer aria-hidden className="size-5" /> {t("addr.runlog")}
      </summary>
      <ul className="tabular pb-2 text-sm">
        {r.runLog.map((l) => (
          <li key={l.site} className="flex justify-between gap-3 py-1">
            <span>{l.site}</span>
            <span className={l.empty ? "text-ink-2" : l.ok ? "text-ok" : "text-alert"}>
              {(l.ms / 1000).toFixed(1)} s, {l.reason ?? (l.empty ? "No results" : l.ok ? t("addr.runlog.ok") : t("addr.runlog.fail"))}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
