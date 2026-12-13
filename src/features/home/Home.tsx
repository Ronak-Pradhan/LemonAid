import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ArrowRight, Building2, Camera, KeyRound, Search } from "lucide-react";
import { LANGS, useLang } from "../../lib/i18n.tsx";
import { PlayDemo } from "./PlayDemo.tsx";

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
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-ok" />
            <span>
              {t("home.eyebrow2")} <LangWord />
            </span>
          </p>
          <h1 className="mt-5 text-5xl leading-[1.02] font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
            <span className="highlight">{t("home.title.a")}</span> {t("home.title.b")}
          </h1>
          <p className="mt-5 max-w-[46ch] text-lg text-ink-2 sm:text-xl">{t("home.lede2")}</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/report"
              className="group inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-ink px-6 text-lg font-bold text-white transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Camera aria-hidden className="size-5 text-lemon" /> {t("home.report.cta")}
              <ArrowRight aria-hidden className="size-5 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              to="/address"
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-control)] border-2 border-ink bg-sheet px-6 text-lg font-bold transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Building2 aria-hidden className="size-5" /> {t("home.address.cta")}
            </Link>
          </div>
          <p className="mt-5 flex items-start gap-2 text-ink-2">
            <KeyRound aria-hidden className="mt-0.5 size-5 shrink-0" />
            {t("home.landlord")}
          </p>
        </div>

        <PlayDemo />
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
          className="group grid content-start gap-3 rounded-[var(--radius-surface)] border-2 border-ink bg-sheet p-6 transition-transform hover:-translate-y-0.5"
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
        <AddressCard />
      </section>
    </div>
  );
}

/** "Free for NYC tenants. Works in" + a language name that changes every 2.6 s. Screen readers get the full list once. */
function LangWord() {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % LANGS.length), 2600);
    return () => clearInterval(id);
  }, []);
  const l = LANGS[i];
  return (
    <>
      <span className="sr-only">{LANGS.map((x) => x.native).join(", ")}</span>
      <span aria-hidden className="inline-block overflow-hidden align-bottom whitespace-nowrap">
        <span key={l.code} lang={l.code} className="animate-[word-in_380ms_var(--ease-out)_both] font-bold text-ink">
          {l.native}
        </span>
      </span>
    </>
  );
}

const EXAMPLES = ["260 Ocean Parkway, Brooklyn", "1520 Sedgwick Ave, Bronx", "45-15 44th St, Queens", "190 Orchard St, Manhattan"];

/** Typewriter placeholder that cycles real NYC addresses; stays still under reduced motion. */
function useTypedPlaceholder(list: string[]) {
  const [text, setText] = useState(list[0]);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let word = 0;
    let n = list[0].length;
    let deleting = true;
    let wait = 1800;
    let id = 0;
    const step = () => {
      const w = list[word];
      if (deleting) {
        n -= 1;
        if (n <= 0) {
          deleting = false;
          word = (word + 1) % list.length;
        }
      } else {
        n += 1;
        if (n >= list[word].length) {
          deleting = true;
          wait = 1800;
        }
      }
      setText((deleting ? w : list[word]).slice(0, Math.max(0, n)));
      id = window.setTimeout(step, wait || (deleting ? 28 : 55));
      wait = 0;
    };
    id = window.setTimeout(step, wait);
    return () => clearTimeout(id);
  }, [list]);
  return text;
}

function AddressCard() {
  const { t } = useLang();
  const navigate = useNavigate();
  const [q, setQ] = useState("");
  const placeholder = useTypedPlaceholder(EXAMPLES);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const v = q.trim() || EXAMPLES[0];
    navigate(`/address?q=${encodeURIComponent(v)}`);
  };
  return (
    <div className="grid content-start gap-3 rounded-[var(--radius-surface)] border-2 border-ink bg-sheet p-6">
      <span className="grid size-12 place-items-center rounded-full bg-info-tint text-info">
        <Building2 aria-hidden className="size-6" />
      </span>
      <h2 className="text-2xl font-bold">{t("home.address.title")}</h2>
      <p className="text-ink-2">{t("home.address.body")}</p>
      <form role="search" onSubmit={submit} className="mt-1 flex items-center gap-2 rounded-[var(--radius-pill)] border-2 border-rule-strong bg-paper p-1.5 pl-4 focus-within:border-ink">
        <label className="min-w-0 flex-1">
          <span className="sr-only">{t("addr.input")}</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={placeholder}
            autoComplete="street-address"
            className="block min-h-11 w-full bg-transparent text-base placeholder:text-ink-2/70 focus:outline-none"
          />
        </label>
        <button type="submit" aria-label={t("addr.check")} className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white transition-transform hover:scale-105 active:scale-95">
          <Search aria-hidden className="size-5" />
        </button>
      </form>
    </div>
  );
}
