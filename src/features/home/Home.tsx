import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Building2, Camera, Search } from "lucide-react";
import { Card } from "../../components/ui/index.ts";
import { LANGS, useLang, type Lang } from "../../lib/i18n.tsx";
import { hasWebGL3D } from "./webgl.ts";

const BuildingBackdrop = lazy(() => import("./BuildingBackdrop.tsx").then((m) => ({ default: m.BuildingBackdrop })));

const HPD_SOURCE = "https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf";

/*
  Home: a light page with one white and blue walk-up fixed behind everything;
  it turns as you scroll. The hero holds the two actions; the "1 in 3" band
  says why; "How it works" explains both flows without repeating the buttons.
*/
export function Home() {
  const { t } = useLang();
  return (
    <div className="space-y-10 sm:space-y-20">
      <Hero />

      <section className="relative overflow-hidden rounded-[28px] bg-ink px-6 py-10 text-white shadow-[0_30px_80px_-30px_rgba(20,33,61,0.55)] sm:px-12 sm:py-16">
        <div className="relative grid items-center gap-6 lg:grid-cols-[auto_1fr] lg:gap-12">
          <p className="font-[family-name:var(--font-display)] text-8xl leading-[0.85] font-medium whitespace-nowrap text-lemon italic sm:text-9xl lg:text-[10rem]">{t("home.proof.figure")}</p>
          <div>
            <blockquote className="max-w-[30ch] font-[family-name:var(--font-display)] text-3xl leading-tight font-medium text-balance sm:text-4xl">{t("home.proof")}</blockquote>
            <p className="mt-4 max-w-[52ch] text-lg text-white/85">{t("home.proof.after")}</p>
            <a href={HPD_SOURCE} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center font-medium text-lemon underline decoration-lemon/50 underline-offset-4 hover:decoration-lemon">
              {t("home.proof.source")}
            </a>
          </div>
        </div>
      </section>

      <section aria-labelledby="how-title" className="space-y-5">
        <h2 id="how-title" className="font-[family-name:var(--font-display)] text-4xl font-medium sm:text-5xl">
          {t("home.how")}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <Card as="div" className="grid content-start gap-3 p-6 sm:p-7">
            <span className="grid size-12 place-items-center rounded-full bg-lemon">
              <Camera aria-hidden className="size-6" />
            </span>
            <h3 className="text-2xl font-bold">{t("home.report.title")}</h3>
            <ol className="grid gap-3">
              {(["home.steps.photo", "home.steps.letter", "home.steps.confirm"] as const).map((k, i) => (
                <li key={k} className="grid grid-cols-[1.75rem_1fr] items-start gap-3 text-ink-2">
                  <span aria-hidden className="tabular grid size-7 place-items-center rounded-full bg-lemon-soft text-sm font-bold text-ink">
                    {i + 1}
                  </span>
                  <span>{t(k)}</span>
                </li>
              ))}
            </ol>
          </Card>
          <AddressCard />
        </div>
      </section>
    </div>
  );
}

function Hero() {
  const { t } = useLang();
  const [gl] = useState(() => typeof document !== "undefined" && hasWebGL3D());
  return (
    <section className="relative -mt-6 flex flex-col items-center pt-8 text-center sm:-mt-10 sm:min-h-[calc(100dvh-4.25rem)] sm:pt-14">
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-[1] mx-auto h-[min(36rem,80%)] max-w-3xl sm:h-[min(44rem,88%)] rounded-[50%] bg-[radial-gradient(closest-side,rgba(244,246,249,0.96),rgba(244,246,249,0.85)_55%,rgba(244,246,249,0))]" />
      <p className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-ink/10 bg-white/80 px-3 py-1.5 text-sm font-semibold text-ink-2 backdrop-blur">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-lemon ring-2 ring-lemon/30" />
        <span>
          {t("home.eyebrow2")} <LangWord />
        </span>
      </p>
      <h1 className="mt-5 max-w-[16ch] text-[3.25rem] leading-[0.98] font-semibold text-balance sm:text-7xl lg:text-[5.5rem]">
        <span className="highlight italic">{t("home.title.a")}</span> {t("home.title.b")}
      </h1>
      <p className="mt-5 max-w-[44ch] text-lg text-ink-2 sm:text-xl">{t("home.lede2")}</p>
      <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
        <Link
          to="/report"
          className="inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-button)] bg-ink px-7 text-lg font-semibold whitespace-nowrap text-white shadow-[0_14px_34px_-12px_rgba(20,33,61,0.6)] transition-[background-color,transform] duration-150 hover:bg-[#22325a] active:scale-[0.98]"
        >
          <Camera aria-hidden className="size-5" /> {t("home.report.cta")}
        </Link>
        <Link
          to="/address"
          className="inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-button)] border border-ink/15 bg-white/85 px-7 text-lg font-semibold whitespace-nowrap text-ink backdrop-blur transition-[background-color,transform] duration-150 hover:bg-white active:scale-[0.98]"
        >
          <Building2 aria-hidden className="size-5" /> {t("home.address.cta")}
        </Link>
      </div>
      {gl ? (
        <Suspense fallback={<div aria-hidden className="h-[17.5rem] sm:hidden" />}>
          <BuildingBackdrop />
        </Suspense>
      ) : null}
    </section>
  );
}

/**
 * Language names in running text. Latin-script names follow the reader's language
 * ("en español" in Spanish, lowercase); other scripts show the native name.
 */
const LANG_IN: Partial<Record<Lang, Partial<Record<Lang, string>>>> = {
  es: { en: "inglés", es: "español" },
};

/** "Free. Rights and letters in" + a language name that changes every 2.6 s. Screen readers get the full list once. */
function LangWord() {
  const { lang } = useLang();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = setInterval(() => setI((n) => (n + 1) % LANGS.length), 2600);
    return () => clearInterval(id);
  }, []);
  const name = (l: (typeof LANGS)[number]) => LANG_IN[lang]?.[l.code] ?? l.native;
  const l = LANGS[i];
  const localized = LANG_IN[lang]?.[l.code];
  return (
    <>
      <span className="sr-only">{LANGS.map(name).join(", ")}</span>
      <span aria-hidden className="inline-block overflow-hidden align-bottom whitespace-nowrap">
        <span key={l.code} lang={localized ? lang : l.code} className="animate-[word-in_380ms_var(--ease-out)_both] font-bold text-ink underline decoration-lemon decoration-2 underline-offset-4">
          {name(l)}
        </span>
      </span>
    </>
  );
}

const EXAMPLES = ["260 Ocean Pkwy, Brooklyn", "1520 Sedgwick Ave, Bronx", "45-15 44th St, Queens", "190 Orchard St, Manhattan"];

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
    <Card as="div" className="grid content-start gap-3 p-6 sm:p-7">
      <span className="grid size-12 place-items-center rounded-full border border-rule bg-paper text-ink">
        <Building2 aria-hidden className="size-6" />
      </span>
      <h3 className="text-2xl font-bold">{t("home.address.title")}</h3>
      <p className="text-ink-2">{t("home.address.body")}</p>
      <form role="search" onSubmit={submit} className="mt-1 flex items-center gap-2 rounded-[var(--radius-pill)] border border-rule-strong bg-paper p-1.5 pl-4 focus-within:border-ink">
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
        <button type="submit" aria-label={t("addr.check")} className="grid size-11 shrink-0 place-items-center rounded-full bg-ink text-white transition-transform duration-150 hover:bg-[#22325a] active:scale-95">
          <Search aria-hidden className="size-5" />
        </button>
      </form>
    </Card>
  );
}
