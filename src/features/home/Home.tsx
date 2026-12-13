import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowRight, Building2, Camera, ArrowDown, Hand, KeyRound, Search } from "lucide-react";
import { LANGS, useLang } from "../../lib/i18n.tsx";
import { PlayDemo } from "./PlayDemo.tsx";
import { hasWebGL3D } from "./webgl.ts";

const BuildingBackdrop = lazy(() => import("./BuildingBackdrop.tsx").then((m) => ({ default: m.BuildingBackdrop })));
const Building3D = lazy(() => import("./Building3D.tsx").then((m) => ({ default: m.Building3D })));

const HPD_SOURCE = "https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf";

/*
  Home. Iteration 2 (default): a light page with one white and blue walk-up
  fixed behind everything; it turns as you scroll. Iteration 1 (the night
  scene you can spin and click) stays available at /?hero=night.
*/
export function Home() {
  const { t } = useLang();
  const [params] = useSearchParams();
  const night = params.get("hero") === "night";
  const [gl] = useState(() => typeof document !== "undefined" && hasWebGL3D());
  return (
    <div className="space-y-16 sm:space-y-24">
      {night ? <NightHero gl={gl} /> : <LightHero gl={gl} />}

      <section className="grid items-center gap-10 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
        <div>
          <p className="text-sm font-bold tracking-wider text-ink-2 uppercase">{t("home.play.kicker")}</p>
          <h2 className="mt-3 text-4xl font-extrabold tracking-tight sm:text-5xl">{t("home.play.title")}</h2>
          <p className="mt-4 max-w-[46ch] text-lg text-ink-2">{t("home.play.body")}</p>
          <p className="mt-5 flex items-start gap-2 text-ink-2">
            <KeyRound aria-hidden className="mt-0.5 size-5 shrink-0" />
            {t("home.landlord")}
          </p>
        </div>
        <PlayDemo />
      </section>

      <section className={`relative overflow-hidden rounded-[24px] px-6 py-10 sm:px-10 sm:py-14 ${night ? "bg-lemon text-ink" : "bg-info text-white"}`}>
        <div className="relative grid items-center gap-6 lg:grid-cols-[auto_1fr] lg:gap-12">
          <p className="tabular text-7xl leading-none font-extrabold sm:text-8xl lg:text-9xl">{t("home.proof.figure")}</p>
          <div>
            <blockquote className="max-w-[34ch] text-2xl font-semibold text-balance sm:text-3xl">{t("home.proof")}</blockquote>
            <p className="mt-3 max-w-[52ch] text-lg">{t("home.proof.after")}</p>
            <a href={HPD_SOURCE} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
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

function LightHero({ gl }: { gl: boolean }) {
  const { t } = useLang();
  return (
    <section className="relative -mt-6 flex min-h-[calc(100dvh-4.25rem)] flex-col items-center pt-8 text-center sm:-mt-10 sm:pt-14">
      {gl ? (
        <Suspense fallback={null}>
          <BuildingBackdrop />
        </Suspense>
      ) : null}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-[1] mx-auto h-[min(36rem,80%)] max-w-3xl rounded-[50%] bg-[radial-gradient(closest-side,rgba(244,246,249,0.96),rgba(244,246,249,0.85)_55%,rgba(244,246,249,0))]" />
      <p className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-info/20 bg-white/80 px-3 py-1.5 text-sm font-semibold text-ink-2 backdrop-blur">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-info" />
        <span>
          {t("home.eyebrow2")} <LangWord tone="text-info" />
        </span>
      </p>
      <h1 className="mt-5 max-w-[16ch] text-5xl leading-[1.02] font-extrabold tracking-tight text-balance sm:text-6xl lg:text-7xl">
        <span className="text-info">{t("home.title.a")}</span> {t("home.title.b")}
      </h1>
      <p className="mt-5 max-w-[44ch] text-lg text-ink-2 sm:text-xl">{t("home.lede2")}</p>
      <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Link
          to="/report"
          className="group inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-info px-6 text-lg font-bold text-white shadow-[0_10px_30px_-10px_rgba(29,78,216,0.7)] transition-transform hover:-translate-y-0.5 active:translate-y-0"
        >
          <Camera aria-hidden className="size-5" /> {t("home.report.cta")}
          <ArrowRight aria-hidden className="size-5 transition-transform group-hover:translate-x-0.5" />
        </Link>
        <Link
          to="/address"
          className="inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-control)] border-2 border-info/30 bg-white/80 px-6 text-lg font-bold text-info backdrop-blur transition-transform hover:-translate-y-0.5 active:translate-y-0"
        >
          <Building2 aria-hidden className="size-5" /> {t("home.address.cta")}
        </Link>
      </div>
      <p className="mt-auto mb-6 inline-flex items-center gap-2 rounded-[var(--radius-pill)] bg-white/85 px-3 py-1.5 text-sm font-semibold text-ink-2 backdrop-blur">
        <ArrowDown aria-hidden className="size-4 animate-bounce motion-reduce:animate-none" /> {t("hero3d.scroll")}
      </p>
    </section>
  );
}

function NightHero({ gl }: { gl: boolean }) {
  const { t } = useLang();
  return (
    <section className="relative -mt-6 ml-[calc(50%-50vw)] w-screen overflow-hidden bg-ink text-white sm:-mt-10">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_60%,rgba(255,216,77,0.16),transparent_55%),radial-gradient(ellipse_at_10%_0%,rgba(122,162,255,0.18),transparent_50%)]" />
      <div className="relative mx-auto grid lg:min-h-[calc(100dvh-4.25rem)] max-w-6xl px-4 sm:px-6 lg:flex lg:items-center">
        <div className="pointer-events-none relative z-10 pt-10 pb-2 sm:pt-14 lg:max-w-[34rem] lg:self-center lg:py-20">
          <p className="pointer-events-auto inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-white/20 bg-white/5 px-3 py-1.5 text-sm font-semibold text-white/85 backdrop-blur">
            <span aria-hidden className="size-2 shrink-0 rounded-full bg-[#4ade80]" />
            <span>
              {t("home.eyebrow2")} <LangWord />
            </span>
          </p>
          <h1 className="mt-5 text-5xl leading-[1.02] font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
            <span className="text-lemon">{t("home.title.a")}</span> {t("home.title.b")}
          </h1>
          <p className="mt-5 max-w-[42ch] text-lg text-white/80 sm:text-xl">{t("home.lede2")}</p>
          <div className="pointer-events-auto mt-7 flex flex-col gap-3 sm:flex-row">
            <Link
              to="/report"
              className="group inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-lemon px-6 text-lg font-bold text-ink transition-transform hover:-translate-y-0.5 active:translate-y-0"
            >
              <Camera aria-hidden className="size-5" /> {t("home.report.cta")}
              <ArrowRight aria-hidden className="size-5 transition-transform group-hover:translate-x-0.5" />
            </Link>
            <Link
              to="/address"
              className="inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-control)] border-2 border-white/70 px-6 text-lg font-bold text-white transition-transform hover:-translate-y-0.5 hover:bg-white/10 active:translate-y-0"
            >
              <Building2 aria-hidden className="size-5" /> {t("home.address.cta")}
            </Link>
          </div>
        </div>
      </div>
      <div className="relative h-[440px] sm:h-[520px] lg:absolute lg:inset-0 lg:h-auto">
        {gl ? (
          <Suspense fallback={null}>
            <Building3D />
          </Suspense>
        ) : null}
        <p className="pointer-events-none absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-[var(--radius-pill)] bg-white/10 px-3 py-1.5 text-sm whitespace-nowrap text-white/85 backdrop-blur lg:left-auto lg:right-6 lg:translate-x-0">
          <Hand aria-hidden className="size-4" /> {t("hero3d.hint")}
        </p>
      </div>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 z-[5] hidden w-[58%] bg-gradient-to-r from-ink via-ink/85 to-transparent lg:block" />
      <ul className="sr-only">
        <li>{t("issue.apt")} 4B: {t("hero3d.pin.4B")}</li>
        <li>{t("issue.apt")} 6A: {t("hero3d.pin.6A")}</li>
        <li>{t("issue.apt")} 2C: {t("hero3d.pin.2C")}</li>
      </ul>
    </section>
  );
}

/** "Free for NYC tenants. Works in" + a language name that changes every 2.6 s. Screen readers get the full list once. */
function LangWord({ tone = "text-lemon" }: { tone?: string }) {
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
        <span key={l.code} lang={l.code} className={`animate-[word-in_380ms_var(--ease-out)_both] font-bold ${tone}`}>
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
