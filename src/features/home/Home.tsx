import { Link } from "react-router";
import { Building2, Camera, KeyRound } from "lucide-react";
import { useT } from "../../lib/i18n.tsx";

const HPD_SOURCE = "https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf";

/*
  Phone order: headline, report, hook, address. 1280: headline over hook on the
  left, the two choices on the right, rows aligned so there is no dead gap.
*/
export function Home() {
  const t = useT();
  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr] lg:gap-x-12 lg:gap-y-10">
      <section className="lg:col-start-1 lg:row-start-1">
        <h1 className="text-4xl font-extrabold sm:text-5xl">{t("home.title")}</h1>
        <p className="mt-3 text-lg text-ink-2">{t("home.lede")}</p>
      </section>

      <Link
        to="/report"
        className="grid gap-3 rounded-[var(--radius-surface)] bg-ink p-5 text-white transition-colors hover:bg-[#22325a] sm:p-6 lg:col-start-2 lg:row-start-1"
      >
        <Camera aria-hidden className="size-9 text-lemon" />
        <span className="text-2xl font-bold">{t("home.report.title")}</span>
        <span className="text-base text-white/85">{t("home.report.body")}</span>
        <span className="mt-1 inline-flex min-h-12 w-fit items-center rounded-[var(--radius-control)] bg-lemon px-5 text-lg font-bold text-ink">
          {t("home.report.cta")}
        </span>
      </Link>

      <figure className="border-l-4 border-ink py-1 pl-4 lg:col-start-1 lg:row-start-2">
        <p className="tabular text-6xl font-extrabold leading-none sm:text-7xl">
          <span className="highlight">{t("home.proof.figure")}</span>
        </p>
        <blockquote className="mt-3 max-w-[52ch] text-lg">{t("home.proof")}</blockquote>
        <figcaption className="mt-1 text-sm text-ink-2">
          <a href={HPD_SOURCE} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline underline-offset-4">
            {t("home.proof.source")}
          </a>
        </figcaption>
      </figure>

      <div className="grid content-start gap-4 lg:col-start-2 lg:row-start-2">
        <Link to="/address" className="grid gap-3 rounded-[var(--radius-surface)] border-2 border-ink bg-sheet p-5 transition-colors hover:bg-paper sm:p-6">
          <Building2 aria-hidden className="size-9" />
          <span className="text-2xl font-bold">{t("home.address.title")}</span>
          <span className="text-base text-ink-2">{t("home.address.body")}</span>
          <span className="mt-1 inline-flex min-h-12 w-fit items-center rounded-[var(--radius-control)] border-2 border-ink px-5 text-lg font-bold">
            {t("home.address.cta")}
          </span>
        </Link>
        <p className="flex items-start gap-2 text-base text-ink-2">
          <KeyRound aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t("home.landlord")}
        </p>
      </div>
    </div>
  );
}
