import { useState } from "react";
import { Link } from "react-router";
import { ArrowRight, Building2, Camera, Droplets, KeyRound } from "lucide-react";
import { StatusPill } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { LiveClock } from "../issue/LiveClock.tsx";
import { Stamp } from "../issue/Proof.tsx";

const HPD_SOURCE = "https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf";

/*
  Hero: promise and two actions on the left, a live example record on the right
  (clock ticking, two attempt stamps). Then the "1 in 3" band, then the two paths.
*/
export function Home() {
  const { t } = useLang();
  return (
    <div className="space-y-14 sm:space-y-20">
      <section className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <div className="animate-[rise-in_600ms_var(--ease-out)_both]">
          <p className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-rule bg-sheet px-3 py-1.5 text-sm font-semibold text-ink-2">
            <span aria-hidden className="size-2 rounded-full bg-ok" /> {t("home.eyebrow")}
          </p>
          <h1 className="mt-5 text-5xl leading-[1.02] font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
            <span className="highlight">{t("home.title.a")}</span> {t("home.title.b")}
          </h1>
          <p className="mt-5 max-w-[46ch] text-lg text-ink-2 sm:text-xl">{t("home.lede2")}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/report"
              className="group inline-flex min-h-14 items-center justify-center gap-2 rounded-full bg-ink px-6 text-lg font-medium text-white transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Camera aria-hidden className="size-5 text-lemon" /> {t("home.report.cta")}
              <ArrowRight aria-hidden className="size-5 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              to="/address"
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-full border border-rule-strong bg-sheet px-6 text-lg font-medium transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Building2 aria-hidden className="size-5" /> {t("home.address.cta")}
            </Link>
          </div>
          <p className="mt-5 flex items-start gap-2 text-ink-2">
            <KeyRound aria-hidden className="mt-0.5 size-5 shrink-0" />
            {t("home.landlord")}
          </p>
        </div>

        <ExampleRecord />
      </section>

      <section className="relative overflow-hidden rounded-[24px] bg-ink px-6 py-10 text-white sm:px-10 sm:py-14">
        <div aria-hidden className="pointer-events-none absolute -bottom-32 -left-20 size-80 rounded-full bg-lemon/20 blur-3xl" />
        <div className="relative grid items-center gap-6 lg:grid-cols-[auto_1fr] lg:gap-12">
          <p className="tabular text-7xl leading-none font-extrabold text-lemon sm:text-8xl lg:text-9xl">{t("home.proof.figure")}</p>
          <div>
            <blockquote className="max-w-[34ch] text-2xl font-semibold text-balance sm:text-3xl">{t("home.proof")}</blockquote>
            <p className="mt-3 max-w-[52ch] text-lg text-white/80">{t("home.proof.after")}</p>
            <a href={HPD_SOURCE} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center text-white/80 underline underline-offset-4 hover:text-white">
              {t("home.proof.source")}
            </a>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <Link
          to="/report"
          className="group grid content-start gap-3 rounded-[var(--radius-surface)] border border-rule shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_rgba(0,0,0,0.05)] bg-sheet p-6 transition-transform hover:-translate-y-0.5"
        >
          <span className="grid size-12 place-items-center rounded-full bg-lemon">
            <Camera aria-hidden className="size-6" />
          </span>
          <span className="text-2xl font-bold">{t("home.report.title")}</span>
          <span className="text-ink-2">{t("home.report.body")}</span>
          <span className="inline-flex items-center gap-1 font-bold">
            {t("home.report.cta")} <ArrowRight aria-hidden className="size-5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
        <Link
          to="/address"
          className="group grid content-start gap-3 rounded-[var(--radius-surface)] border border-rule shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_rgba(0,0,0,0.05)] bg-sheet p-6 transition-transform hover:-translate-y-0.5"
        >
          <span className="grid size-12 place-items-center rounded-full bg-info-tint text-info">
            <Building2 aria-hidden className="size-6" />
          </span>
          <span className="text-2xl font-bold">{t("home.address.title")}</span>
          <span className="text-ink-2">{t("home.address.body")}</span>
          <span className="inline-flex items-center gap-1 font-bold">
            {t("home.address.cta")} <ArrowRight aria-hidden className="size-5 transition-transform group-hover:translate-x-0.5" />
          </span>
        </Link>
      </section>
    </div>
  );
}

/** A live example of the repair record, built from the real components. Clearly labeled as an example. */
function ExampleRecord() {
  const { t } = useLang();
  const [from] = useState(() => new Date(Date.now() - (6 * 86_400 + 14 * 3600 + 3 * 60) * 1000).toISOString());
  return (
    <figure className="relative animate-[rise-in_700ms_120ms_var(--ease-out)_both]" aria-label={t("home.example")}>
      <div aria-hidden className="pointer-events-none absolute -inset-6 -z-10 rounded-[40px] bg-lemon/40 blur-2xl" />
      <div className="rounded-[22px] border border-rule bg-sheet p-4 shadow-[0_30px_60px_-24px_rgba(20,33,61,0.45)] sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-semibold">
            <Droplets aria-hidden className="size-5 text-info" /> {t("home.example.cat")}
          </p>
          <span className="rounded-md bg-paper px-2 py-0.5 text-xs font-bold tracking-wide text-ink-2 uppercase">{t("home.example.tag")}</span>
        </div>
        <p className="mt-1 text-sm text-ink-2">{t("home.example.apt")}</p>

        <div className="relative mt-4 overflow-hidden rounded-[var(--radius-surface)] bg-ink p-4 text-white">
          <div aria-hidden className="pointer-events-none absolute -top-20 -right-16 size-48 rounded-full bg-lemon/25 blur-3xl" />
          <p className="relative mb-3 text-xs font-bold tracking-wider text-white/80 uppercase">{t("issue.clock.title")}</p>
          <div className="relative">
            <LiveClock from={from} />
          </div>
        </div>

        <ul className="mt-4 grid gap-2">
          <li className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-alert/40 bg-alert-tint p-3">
            <span className="min-w-0">
              <span className="block text-sm font-bold">{t("issue.attempt")} 1</span>
              <span className="block text-sm text-ink-2">{t("home.example.reason1")}</span>
            </span>
            <Stamp pass={false} className="shrink-0 [animation-delay:700ms]" />
          </li>
          <li className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-ok/40 bg-ok-tint p-3">
            <span className="min-w-0">
              <span className="block text-sm font-bold">{t("issue.attempt")} 2</span>
              <span className="block text-sm text-ink-2">{t("home.example.reason2")}</span>
            </span>
            <Stamp pass className="shrink-0 [animation-delay:1100ms]" />
          </li>
        </ul>
        <div className="mt-4 flex items-center justify-between gap-2">
          <StatusPill status="fixed_pending" />
        </div>
      </div>
    </figure>
  );
}
