import { useEffect, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { BadgeCheck, Building2, Camera, FileText, Link2, Printer, Search, Timer } from "lucide-react";
import { Card } from "../../components/ui/index.ts";
import { LANGS, useLang, type Lang } from "../../lib/i18n.tsx";
import { InkStreet } from "./InkStreet.tsx";

const HPD_SOURCE = "https://www.nyc.gov/assets/hpd/downloads/pdfs/services/certification-of-corrections-cy24.pdf";

/**
 * A live seeded repair record (tenant view) visitors can open from the hero.
 * Set VITE_EXAMPLE_RECORD at build time: an app path ("/issue/<id>") or a full URL.
 * Unset: the link is hidden. The record itself carries the "Demo data" badge.
 */
const EXAMPLE_RECORD = ((import.meta.env.VITE_EXAMPLE_RECORD as string | undefined) ?? "").trim();

/*
  Home: a light page with one white and blue walk-up fixed behind everything;
  it turns as you scroll. The hero holds the two actions; the "1 in 3" band
  says why; "How it works" explains both flows without repeating the buttons;
  then the other side of the repair (landlords and pros) and a quiet line of
  sources and tools.
*/
export function Home() {
  const { t } = useLang();
  return (
    <div className="space-y-10 sm:space-y-20">
      <Hero />

      <section className="relative overflow-hidden rounded-[28px] border border-rule bg-sheet px-6 py-10 shadow-[var(--shadow-card)] sm:px-12 sm:py-14">
        <div className="relative grid items-center gap-6 lg:grid-cols-[auto_1fr] lg:gap-12">
          <p className="font-[family-name:var(--font-display)] text-8xl leading-[0.85] font-medium whitespace-nowrap italic sm:text-9xl">
            <span className="ink-mark">{t("home.proof.figure")}</span>
          </p>
          <div>
            <blockquote className="max-w-[30ch] font-[family-name:var(--font-display)] text-3xl leading-tight font-medium text-balance sm:text-4xl">{t("home.proof")}</blockquote>
            <p className="mt-4 max-w-[52ch] text-lg text-ink-2">{t("home.proof.after")}</p>
            <a href={HPD_SOURCE} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center font-medium underline decoration-rule-strong underline-offset-4 hover:decoration-ink">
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
        <h2 id="side-title" className="font-[family-name:var(--font-display)] text-4xl font-medium sm:text-5xl">
          {t("home.side.title")}
        </h2>
        <p className="mt-3 max-w-[40ch] text-lg text-ink-2">{t("home.side.lede")}</p>
      </div>
      <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
        {SIDE.map(({ key, Icon }) => (
          <li key={key} className="grid grid-cols-[2.75rem_1fr] items-start gap-x-4">
            <span className="grid size-11 place-items-center rounded-full border border-rule bg-paper text-ink">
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
    "mt-4 inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-button)] bg-white/80 px-4 font-semibold text-ink-2 underline decoration-rule-strong underline-offset-4 backdrop-blur transition-colors duration-150 hover:text-ink hover:decoration-ink";
  const body = (
    <>
      <FileText aria-hidden className="size-5 shrink-0 text-ink" /> {t("home.example")}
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

type Role = "rent" | "move" | "own";

const ROLE_COPY: Record<Role, { a: string; b: string; c: string; body: string; primary: [string, string]; secondary: [string, string] }> = {
  rent: { a: "home.rent.a", b: "home.rent.b", c: "home.rent.c", body: "home.rent.body", primary: ["/report", "home.report.cta"], secondary: ["/address", "home.address.cta"] },
  move: { a: "home.move.a", b: "home.move.b", c: "home.move.c", body: "home.move.body", primary: ["/address", "home.address.cta"], secondary: ["/report", "home.report.cta"] },
  own: { a: "home.own.a", b: "home.own.b", c: "home.own.c", body: "home.own.body", primary: ["/address", "home.own.cta"], secondary: ["#how-title", "home.how"] },
};

const PRIMARY_LINK =
  "inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-button)] bg-[image:var(--metal-dark)] px-7 text-lg font-medium whitespace-nowrap text-[#f4f1ea] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_10px_24px_-12px_rgba(30,32,36,0.6)] transition-transform duration-150 hover:brightness-110 active:scale-[0.98]";
const SECONDARY_LINK =
  "inline-flex min-h-14 items-center justify-center gap-2 rounded-[var(--radius-button)] border border-rule-strong/60 bg-[image:var(--metal-light)] px-7 text-lg font-medium whitespace-nowrap text-ink shadow-[inset_0_1px_0_#fff,0_6px_16px_-10px_rgba(30,32,36,0.35)] transition-transform duration-150 active:scale-[0.98]";

function Hero() {
  const { t } = useLang();
  const [role, setRole] = useState<Role>("rent");
  const copy = ROLE_COPY[role];
  const roles: [Role, string][] = [
    ["rent", "home.role.rent"],
    ["move", "home.role.move"],
    ["own", "home.role.own"],
  ];
  const link = ([to, key]: [string, string], cls: string) =>
    to.startsWith("#") ? (
      <a href={to} className={cls}>
        {t(key)}
      </a>
    ) : (
      <Link to={to} className={cls}>
        {to === "/report" ? <Camera aria-hidden className="size-5" /> : <Building2 aria-hidden className="size-5" />} {t(key)}
      </Link>
    );
  return (
    <section className="flex flex-col items-center pt-6 text-center sm:pt-10">
      <p className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-rule bg-sheet/80 px-3 py-1.5 text-sm font-medium text-ink-2">
        <span aria-hidden className="size-2 shrink-0 rounded-full bg-lemon ring-2 ring-lemon/30" />
        <span>
          {t("home.eyebrow2")} <LangWord />
        </span>
      </p>
      <div role="tablist" aria-label={t("home.who")} className="mt-6 grid w-full max-w-md grid-cols-3 gap-1 rounded-[22px] border border-rule bg-[#eae5da] p-1 sm:inline-flex sm:w-auto sm:max-w-none sm:rounded-[var(--radius-pill)]">
        {roles.map(([id, key]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={role === id}
            onClick={() => setRole(id)}
            className={
              "min-h-11 rounded-[18px] px-2 text-sm leading-tight font-medium transition-[background-color,color,transform] duration-200 active:scale-[0.97] sm:rounded-[var(--radius-pill)] sm:px-4 sm:text-[0.95rem] " +
              (role === id ? "bg-ink text-[#f4f1ea] shadow-[0_4px_14px_rgba(43,43,40,0.18)]" : "text-ink-2 hover:text-ink")
            }
          >
            {t(key)}
          </button>
        ))}
      </div>
      <div key={role} className="ink-fade flex flex-col items-center">
        <h1 className="mt-7 max-w-[14ch] text-[3.25rem] leading-[0.98] font-normal text-balance sm:text-7xl lg:text-[5.5rem]">
          <span className="ink-metal-text">{t(copy.a)}</span> <i className="ink-mark">{t(copy.b)}</i>
          <span className="ink-metal-text">{t(copy.c)}</span>
        </h1>
        <p className="mt-5 max-w-[46ch] text-lg text-ink-2 sm:text-xl">{t(copy.body)}</p>
        <div className="mt-7 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
          {link(copy.primary, PRIMARY_LINK)}
          {link(copy.secondary, SECONDARY_LINK)}
        </div>
        <ExampleLink />
      </div>
      <div className="mt-10 w-full sm:mt-14">
        <InkStreet />
      </div>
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
        <button type="submit" aria-label={t("addr.check")} className="grid size-11 shrink-0 place-items-center rounded-full bg-[image:var(--metal-dark)] text-[#f4f1ea] transition-transform duration-150 hover:brightness-110 active:scale-95">
          <Search aria-hidden className="size-5" />
        </button>
      </form>
    </Card>
  );
}
