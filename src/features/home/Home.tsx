import { lazy, Suspense, useEffect, useId, useState, type ComponentType, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Banknote, BadgeCheck, Building2, Camera, FileText, FileWarning, Link2, MessageSquareQuote, Printer, ScanSearch, Search, Send, ShieldAlert, Timer, Wrench } from "lucide-react";
import { Card, cx } from "../../components/ui/index.ts";
import { LANGS, useLang, type Lang } from "../../lib/i18n.tsx";
import { hasWebGL3D } from "./webgl.ts";

const BuildingBackdrop = lazy(() => import("./BuildingBackdrop.tsx").then((m) => ({ default: m.BuildingBackdrop })));

const HPD_SOURCE = "https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf";

/**
 * A live seeded repair record (tenant view) visitors can open from the hero.
 * Set VITE_EXAMPLE_RECORD at build time: an app path ("/issue/<id>") or a full URL.
 * Unset: the link is hidden. The record itself carries the "Demo data" badge.
 */
const EXAMPLE_RECORD = ((import.meta.env.VITE_EXAMPLE_RECORD as string | undefined) ?? "").trim();

/*
  Home (iteration 3): warm paper, lemon as the lead colour, and one brick
  walk-up fixed behind everything; it turns as you scroll. The hero holds the two actions; the "1 in 3" band
  says why; "How it works" explains both flows without repeating the buttons;
  then the other side of the repair (landlords and pros) and a quiet line of
  sources and tools.
*/
export function Home() {
  const { t } = useLang();
  return (
    <div className="space-y-10 sm:space-y-20">
      <Hero />

      <section className="relative overflow-hidden rounded-[24px] bg-lemon px-6 py-10 text-ink sm:px-10 sm:py-14">
        <div className="relative grid items-center gap-6 lg:grid-cols-[auto_1fr] lg:gap-12">
          <p className="tabular text-7xl leading-none font-extrabold sm:text-8xl lg:text-9xl">{t("home.proof.figure")}</p>
          <div>
            <blockquote className="max-w-[34ch] text-2xl font-semibold text-balance sm:text-3xl">{t("home.proof")}</blockquote>
            <p className="mt-3 max-w-[52ch] text-lg">{t("home.proof.after")}</p>
            <a href={HPD_SOURCE} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center font-semibold underline decoration-ink/40 underline-offset-4 transition-colors duration-150 hover:decoration-ink">
              {t("home.proof.source")}
            </a>
          </div>
        </div>
      </section>

      <section aria-labelledby="how-title" className="space-y-5">
        <h2 id="how-title" className="text-3xl font-semibold sm:text-4xl">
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

      <OtherSide />
      <Credits />
    </div>
  );
}

const SIDE = [
  { key: "claim", Icon: Link2 },
  { key: "clock", Icon: Timer },
  { key: "photo", Icon: BadgeCheck },
  { key: "proof", Icon: Printer },
] as const;

/** The two-sided story: what the landlord and the pro get from the tenant's link. */
function OtherSide() {
  const { t } = useLang();
  return (
    <section aria-labelledby="side-title" className="grid gap-6 rounded-[var(--radius-surface)] border border-rule/80 bg-sheet p-6 shadow-card sm:p-8 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,2fr)] lg:gap-10">
      <div className="lg:pt-1">
        <h2 id="side-title" className="text-3xl font-semibold sm:text-4xl">
          {t("home.side.title")}
        </h2>
        <p className="mt-3 max-w-[40ch] text-lg text-ink-2">{t("home.side.lede")}</p>
      </div>
      <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {SIDE.map(({ key, Icon }) => (
          <li key={key} className="grid grid-cols-[2.75rem_1fr] items-start gap-x-4">
            <span className="grid size-11 place-items-center rounded-full bg-lemon-soft text-ink">
              <Icon aria-hidden className="size-5" />
            </span>
            <span>
              <span className="block text-lg font-bold">{t(`home.side.${key}.title`)}</span>
              <span className="mt-1 block text-ink-2">{t(`home.side.${key}.body`)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Where the numbers come from and what it is built with: plain text, no logos. */
function Credits() {
  const { t } = useLang();
  return (
    <dl className="flex flex-col gap-x-12 gap-y-3 text-ink-2 sm:flex-row sm:flex-wrap">
      <div className="sm:flex sm:flex-wrap sm:gap-x-2">
        <dt className="font-semibold text-ink">{t("home.cred.data")}</dt>
        <dd>{t("home.cred.sources")}</dd>
      </div>
      <div className="sm:flex sm:flex-wrap sm:gap-x-2">
        <dt className="font-semibold text-ink">{t("home.cred.built")}</dt>
        <dd>{t("home.cred.tools")}</dd>
      </div>
    </dl>
  );
}

/** Opens the live example record. App paths stay in the app; full URLs are plain links. */
function ExampleLink() {
  const { t } = useLang();
  if (!EXAMPLE_RECORD) return null;
  const cls =
    "mt-4 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-button)] bg-white/80 px-4 font-semibold text-ink-2 underline decoration-ink/30 underline-offset-4 backdrop-blur transition-colors duration-150 hover:text-ink hover:decoration-ink";
  const body = (
    <>
      <FileText aria-hidden className="size-5 shrink-0 text-brick" /> {t("home.example")}
    </>
  );
  return EXAMPLE_RECORD.startsWith("/") ? (
    <Link to={EXAMPLE_RECORD} className={cls}>
      {body}
    </Link>
  ) : (
    <a href={EXAMPLE_RECORD} className={cls}>
      {body}
    </a>
  );
}

type Icon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

/**
 * A hero button with a short explanation of what happens next.
 * Mouse hover or keyboard focus opens a small card under the button (Escape closes it;
 * the pointer can move onto it). Phones and touch screens get a one-line hint under
 * the button instead. Screen readers always hear the full card via aria-describedby.
 */
function HeroAction({ to, primary, Icon, label, hint, lead, items }: { to: string; primary?: boolean; Icon: Icon; label: string; hint: string; lead: string; items: [Icon, string][] }) {
  const tipId = useId();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open]);
  return (
    <div
      className="relative flex flex-col items-stretch sm:items-center"
      onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
      onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
    >
      <Link
        to={to}
        aria-describedby={tipId}
        onFocus={(e) => e.currentTarget.matches(":focus-visible") && setOpen(true)}
        onBlur={() => setOpen(false)}
        className={cx(
          "inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-button)] px-7 text-lg font-bold whitespace-nowrap text-ink transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.98]",
          primary
            ? "border border-ink/15 bg-lemon shadow-[0_12px_28px_-14px_rgba(120,84,0,0.75)] hover:bg-lemon-deep"
            : "border-2 border-ink bg-white/90 backdrop-blur hover:bg-white",
        )}
      >
        <Icon aria-hidden className="size-5" /> {label}
      </Link>
      <p aria-hidden className="mt-1.5 px-2 text-base text-ink-2 sm:max-w-[17rem] sm:[@media(hover:hover)]:hidden">
        {hint}
      </p>
      {/* pt-3 instead of a margin: no gap, so the pointer can travel onto the card. */}
      <div
        id={tipId}
        role="tooltip"
        className={cx(
          "absolute top-full left-1/2 z-20 w-[22rem] -translate-x-1/2 pt-3 text-left transition-[opacity,translate,visibility] duration-150 max-sm:hidden",
          open ? "visible translate-y-0 opacity-100" : "invisible translate-y-1 opacity-0",
        )}
      >
        <div className="relative rounded-[var(--radius-surface)] border border-rule bg-sheet p-4 shadow-[0_2px_4px_rgba(20,33,61,0.06),0_18px_40px_-12px_rgba(20,33,61,0.28)]">
          <span aria-hidden className="absolute -top-[7px] left-1/2 size-3 -translate-x-1/2 rotate-45 border-t border-l border-rule bg-sheet" />
          <p className="font-bold">{lead}</p>{" "}
          <ul className="mt-2.5 grid gap-2">
            {items.map(([ItemIcon, text]) => (
              <li key={text} className="grid grid-cols-[2rem_1fr] items-start gap-3 text-ink-2">
                <span className="grid size-8 place-items-center rounded-full bg-lemon-soft text-ink">
                  <ItemIcon aria-hidden className="size-4" />
                </span>
                <span className="pt-1 leading-snug">{text}</span>{" "}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function Hero() {
  const { t } = useLang();
  const [gl] = useState(() => typeof document !== "undefined" && hasWebGL3D());
  return (
    <section className="relative -mt-6 flex flex-col items-center pt-8 text-center sm:-mt-10 sm:min-h-[calc(100dvh-4.25rem)] sm:pt-14">
      {/* Paper wash behind the words; the walk-up still reads around and below them. */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 -z-[1] mx-auto h-[min(36rem,80%)] max-w-4xl rounded-[50%] bg-[radial-gradient(closest-side,color-mix(in_srgb,var(--color-paper)_97%,transparent),color-mix(in_srgb,var(--color-paper)_92%,transparent)_58%,transparent)] sm:h-[min(40rem,78%)]" />
      <p className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-ink/10 bg-white/85 px-3 py-1.5 text-sm font-semibold text-ink-2 backdrop-blur">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-brick" />
        <span>
          {t("home.eyebrow2")} <LangWord />
        </span>
      </p>
      <h1 className="mt-5 max-w-[16ch] text-[3.25rem] leading-[0.98] font-semibold text-balance sm:text-7xl lg:text-[5.5rem]">
        <span className="rounded-[0.14em] bg-[linear-gradient(to_bottom,transparent_0_50%,var(--color-lemon)_50%_90%,transparent_90%)] px-[0.1em] italic [box-decoration-break:clone] [-webkit-box-decoration-break:clone]">
          {t("home.title.a")}
        </span>{" "}
        <span className="[text-shadow:0_0_2px_var(--color-paper),0_0_14px_var(--color-paper),0_0_32px_var(--color-paper)]">{t("home.title.b")}</span>
      </h1>
      <p className="mt-5 max-w-[44ch] text-lg text-ink-2 [text-shadow:0_0_2px_var(--color-paper),0_0_12px_var(--color-paper)] sm:text-xl">{t("home.lede2")}</p>
      <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:items-start">
        <HeroAction
          to="/report"
          primary
          Icon={Camera}
          label={t("home.report.cta")}
          hint={t("home.report.hint")}
          lead={t("home.report.tip.lead")}
          items={[
            [Camera, t("home.report.tip.photo")],
            [ScanSearch, t("home.report.tip.ai")],
            [Send, t("home.report.tip.letter")],
            [Timer, t("home.report.tip.clock")],
          ]}
        />
        <HeroAction
          to="/address"
          Icon={Building2}
          label={t("home.address.cta")}
          hint={t("home.address.hint")}
          lead={t("home.address.tip.lead")}
          items={[
            [FileWarning, t("home.address.tip.violations")],
            [Wrench, t("home.address.tip.speed")],
            [ShieldAlert, t("home.address.tip.scam")],
            [Banknote, t("home.address.tip.rent")],
            [MessageSquareQuote, t("home.address.tip.quotes")],
          ]}
        />
      </div>
      <ExampleLink />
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
        <span key={l.code} lang={localized ? lang : l.code} className="inline-block animate-[word-in_380ms_var(--ease-out)_both] font-bold text-brick">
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
      <span className="grid size-12 place-items-center rounded-full bg-brick-tint text-brick">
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
