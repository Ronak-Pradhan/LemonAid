import { useEffect, useRef, type ReactNode } from "react";
import { Link } from "react-router";
import {
  Building2, Check, Citrus, CircleSlash, FastForward, Globe, Landmark, Link2, LoaderCircle, MessageSquareQuote,
  Minus, RotateCcw, ScrollText, ShieldAlert, Timer, Wallet,
} from "lucide-react";
import { Badge, Button, cx } from "../../../components/ui/index.ts";
import { CARD_META, CARD_ORDER, TRACES, type CardId, type RunTrace, type Source } from "./trace.ts";
import { FLY_MS, cardFindings, type Landing, type Phase, type Timed, statusLabel } from "./playback.ts";

/* Shared pieces of the three /lab/stringlog prototypes: shell, chips, status, cards, flights. */

export const DIRECTIONS = [
  { n: 1, name: "Live agent feed", line: "A run feed beside the map: each site types in, finds one thing, and that thing flies into its card." },
  { n: 2, name: "Browser in the browser", line: "A small browser visits each site; a lemon highlighter sweeps the fact String extracts and lifts it out." },
  { n: 3, name: "Route map", line: "The building in the middle, each source a stop around it; one line travels stop to stop." },
] as const;

type ShellProps = {
  n: 1 | 2 | 3;
  trace: RunTrace;
  onTrace: (id: RunTrace["id"]) => void;
  t: number;
  end: number;
  onReplay: () => void;
  onSkip: () => void;
  done: boolean;
  children: ReactNode;
};

export function LabShell({ n, trace, onTrace, t, end, onReplay, onSkip, done, children }: ShellProps) {
  const dir = DIRECTIONS[n - 1];
  return (
    <div className="space-y-3 sm:space-y-4">
      <header className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-ink-2">
            <Link to="/lab/stringlog" className="inline-flex min-h-9 items-center font-semibold text-info underline underline-offset-4">Run log lab</Link>
            <span aria-hidden className="hidden sm:inline">/</span>
            <span className="hidden sm:inline">Direction {n} of 3</span>
            <Badge kind="prototype">Prototype</Badge>
          </p>
          <nav aria-label="Directions" className="flex shrink-0 gap-1">
            {DIRECTIONS.map((d) => (
              <Link
                key={d.n}
                to={`/lab/stringlog/${d.n}`}
                aria-current={d.n === n ? "page" : undefined}
                aria-label={`Direction ${d.n}: ${d.name}`}
                className={cx(
                  "inline-flex size-11 items-center justify-center rounded-full font-semibold tabular",
                  d.n === n ? "bg-ink text-white" : "border border-rule bg-sheet text-ink hover:bg-paper",
                )}
              >
                {d.n}
              </Link>
            ))}
          </nav>
        </div>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <h1 className="text-[2.1rem] sm:text-[2.75rem]">{dir.name}</h1>
          <div className="flex items-center gap-2">
            <div role="group" aria-label="Input" className="flex min-w-0 flex-1 rounded-full border border-rule/80 bg-sheet p-1 shadow-card lg:flex-none">
              {(Object.values(TRACES) as RunTrace[]).map((tr) => (
                <button
                  key={tr.id}
                  type="button"
                  aria-pressed={tr.id === trace.id}
                  onClick={() => onTrace(tr.id)}
                  className={cx(
                    "inline-flex min-h-10 flex-1 items-center justify-center gap-1.5 rounded-full px-3 text-[15px] font-semibold whitespace-nowrap transition-colors sm:px-4 lg:flex-none",
                    tr.id === trace.id ? "bg-ink text-white" : "text-ink-2 hover:text-ink",
                  )}
                >
                  {tr.id === "address" ? <Building2 aria-hidden className="size-4" /> : <Link2 aria-hidden className="size-4" />}
                  {tr.label}
                </button>
              ))}
            </div>
            <Button variant="secondary" onClick={onReplay} aria-label="Replay" icon={<RotateCcw aria-hidden className="size-5 shrink-0 sm:size-4" />} className="w-11 shrink-0 !px-0 sm:w-auto sm:!px-4 [&>span]:sr-only sm:[&>span]:not-sr-only">
              Replay
            </Button>
            <Button variant="quiet" onClick={onSkip} disabled={done} aria-label="Skip to the end" icon={<FastForward aria-hidden className="size-5 shrink-0 sm:size-4" />} className="w-11 shrink-0 !px-0 sm:w-auto sm:!px-3 [&>span]:sr-only sm:[&>span]:not-sr-only">
              Skip
            </Button>
          </div>
        </div>
      </header>
      <div className="space-y-1.5">
        <p className="truncate text-[15px] text-ink-2" title={trace.input}>
          <span className="font-semibold text-ink">Checking</span> {trace.input}
        </p>
        <div aria-hidden className="h-1 overflow-hidden rounded-full bg-rule/50">
          <div className="h-full rounded-full bg-lemon-deep" style={{ width: `${Math.min(100, (t / end) * 100)}%` }} />
        </div>
      </div>

      {children}
    </div>
  );
}

/** Favicon-style chip: a letter for web sites, an icon for city records and our own data. No copied logos. */
export function SiteChip({ domain, by, className }: { domain: string; by: Source; className?: string }) {
  const base = "inline-flex shrink-0 items-center justify-center rounded-[7px] font-bold leading-none";
  if (by === "city") return <span aria-hidden className={cx(base, "bg-ink text-white", className ?? "size-7")}><Landmark className="size-[55%]" /></span>;
  if (by === "lemonaid") return <span aria-hidden className={cx(base, "bg-lemon text-ink", className ?? "size-7")}><Citrus className="size-[55%]" /></span>;
  return (
    <span aria-hidden className={cx(base, "border border-ink/15 bg-lemon-soft text-ink", className ?? "size-7 text-sm")}>
      {domain.replace(/^www\./, "").charAt(0).toUpperCase()}
    </span>
  );
}

export function ByTag({ by, demo, short }: { by: Source; demo?: boolean; short?: boolean }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {by === "string" ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-lemon px-2 py-0.5 text-[13px] font-semibold text-ink"><Globe aria-hidden className="size-3.5" />String</span>
      ) : by === "city" ? (
        <span className="inline-flex items-center gap-1 rounded-full border border-rule bg-paper px-2 py-0.5 text-[13px] font-semibold text-ink-2">{short ? "City" : "NYC Open Data"}</span>
      ) : (
        <span className="inline-flex items-center gap-1 rounded-full border border-rule bg-paper px-2 py-0.5 text-[13px] font-semibold text-ink-2">LemonAid</span>
      )}
      {demo && !short && <span className="rounded-full border border-dashed border-ink/50 bg-lemon-soft px-2 py-0.5 text-[13px] font-medium text-ink">Recorded run</span>}
    </span>
  );
}

export function StatusPill({ step, phase }: { step: Timed; phase: Phase }) {
  const label = statusLabel(step, phase);
  if (!label) return null;
  const working = phase === "work1" || phase === "work2";
  const tone = working
    ? "bg-info-tint text-info"
    : step.outcome === "found" ? "bg-ok-tint text-ok" : step.outcome === "empty" ? "bg-paper text-ink-2 border border-rule" : "bg-wait-tint text-wait";
  const Icon = working ? LoaderCircle : step.outcome === "found" ? Check : step.outcome === "empty" ? Minus : CircleSlash;
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap", tone)}>
      <Icon aria-hidden className={cx("size-3.5", working && "motion-safe:animate-spin")} />
      {label}
    </span>
  );
}

export const secs = (ms: number) => (ms < 1000 ? `${ms} ms` : `${(ms / 1000).toFixed(1)} s`);

const CARD_ICON: Record<CardId, typeof Building2> = {
  building: Building2, city: ScrollText, repairs: Timer, rent: Wallet, tenants: MessageSquareQuote, checks: ShieldAlert,
};

type CardsProps = {
  trace: RunTrace;
  lands: Landing[];
  t: number;
  done: boolean;
  className?: string;
  /** Hide the icon tile on very small cards. */
  dense?: boolean;
};

/** The six result cards. Each finding appears when its chip lands (data-card is the flight target). */
export function ResultCards({ trace, lands, t, done, className, dense }: CardsProps) {
  return (
    <ul className={cx("grid gap-2.5", className)} aria-label="Results">
      {CARD_ORDER.map((id) => {
        const got = cardFindings(lands, id, t);
        const fresh = got.some((l) => t - l.land < 650);
        const Icon = CARD_ICON[id];
        const empty = trace.emptyCards[id];
        const runOver = done || t >= Math.max(0, ...lands.map((l) => l.land));
        return (
          <li
            key={id}
            data-card={id}
            className={cx(
              "min-w-0 rounded-[var(--radius-control)] border bg-sheet p-3 shadow-card transition-[background-color,border-color,box-shadow] duration-500",
              fresh ? "border-lemon-deep bg-lemon-soft shadow-[0_0_0_3px_var(--color-lemon)]" : "border-rule/80",
            )}
          >
            <p className="flex items-center gap-2 text-[15px] font-semibold">
              {!dense && (
                <span aria-hidden className={cx("inline-flex size-6 shrink-0 items-center justify-center rounded-md", got.length ? "bg-lemon text-ink" : "bg-paper text-ink-2")}>
                  <Icon className="size-3.5" />
                </span>
              )}
              <span className="truncate">{CARD_META[id].title}</span>
            </p>
            <div className="mt-1.5 space-y-1 text-[15px] leading-snug lg:text-[14px]">
              {id === "building" && got.length > 0 && !got.some((l) => l.text === trace.building.label) && <p className="font-semibold">{trace.building.label}</p>}
              {got.map((l) => (
                <p key={l.step.id + l.idx} className={cx("motion-safe:animate-[card-in_380ms_var(--ease-out)] lg:line-clamp-2", l.quote && "line-clamp-3 italic")}>
                  {l.quote ? `“${l.text}”` : l.text}
                  {l.step.demo && <span className="mt-0.5 block text-[13px] font-medium not-italic text-ink-2">Recorded run</span>}
                </p>
              ))}
              {!got.length && (runOver && empty ? (
                <p className="text-ink-2">{empty}</p>
              ) : (
                <span aria-hidden className="block space-y-1.5 pt-1">
                  <span className="block h-2.5 w-4/5 rounded-full bg-rule/60 motion-safe:animate-pulse" />
                  <span className="block h-2.5 w-1/2 rounded-full bg-rule/45 motion-safe:animate-pulse" />
                </span>
              ))}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

export const FLY_CHIP =
  "pointer-events-none fixed z-50 max-w-[16rem] truncate rounded-full border border-lemon-deep bg-lemon px-3 py-1 text-[14px] font-semibold text-ink shadow-[0_8px_24px_rgba(20,33,61,0.18)]";

/**
 * Launches a chip from the finding's source element to its card when the clock passes the
 * lift-off time. Skipping straight past a landing launches nothing; reduced motion never flies.
 */
export function useFlights(opts: {
  lands: Landing[];
  t: number;
  reduced: boolean;
  runKey: string;
  source: (l: Landing) => Element | null | undefined;
  root?: () => ParentNode | null;
}) {
  const { lands, t, reduced, runKey, source, root } = opts;
  const launched = useRef(new Set<string>());
  const lastT = useRef(0);
  // runKey changes on replay and trace switch.
  useEffect(() => {
    launched.current = new Set();
    lastT.current = 0;
  }, [runKey]);

  useEffect(() => {
    const prev = lastT.current;
    lastT.current = t;
    if (reduced || t < prev) return;
    for (const l of lands) {
      const key = l.step.id + ":" + l.idx;
      if (launched.current.has(key) || t < l.lift || t >= l.land || prev < l.lift - 400) continue;
      launched.current.add(key);
      const scope = root?.() ?? document;
      const target = scope.querySelector(`[data-card="${l.card}"]`);
      const from = source(l);
      if (!target) continue;
      fly(l.text, from ?? null, target);
    }
  }, [t, lands, reduced, source, root]);
}

function fly(text: string, from: Element | null, to: Element) {
  const tr = to.getBoundingClientRect();
  const fr = from?.getBoundingClientRect() ?? new DOMRect(tr.left, tr.top - 80, tr.width, 30);
  const el = document.createElement("div");
  el.className = FLY_CHIP;
  el.textContent = text;
  el.style.left = `${fr.left}px`;
  el.style.top = `${fr.top}px`;
  document.body.appendChild(el);
  const w = el.offsetWidth;
  const dx = tr.left + Math.min(16, tr.width / 2) - fr.left;
  const dy = tr.top + tr.height / 2 - 14 - fr.top;
  const anim = el.animate(
    [
      { transform: "translate(0,0) scale(0.6)", opacity: 0 },
      { transform: "translate(0,-12px) scale(1.06)", opacity: 1, offset: 0.2 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 40}px) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${Math.max(0.55, Math.min(1, tr.width / Math.max(w, 1)))})`, opacity: 0.15 },
    ],
    { duration: FLY_MS, easing: "cubic-bezier(0.45, 0, 0.2, 1)", fill: "forwards" },
  );
  anim.onfinish = () => el.remove();
  anim.oncancel = () => el.remove();
  setTimeout(() => el.remove(), FLY_MS + 200);
}
