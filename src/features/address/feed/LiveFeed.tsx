import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Citrus, CircleSlash, CornerDownRight, Globe, Landmark, LoaderCircle, Minus, Timer } from "lucide-react";
import { cx } from "../../../components/ui/index.ts";
import { useLang } from "../../../lib/i18n.tsx";
import { plural } from "../format.ts";
import {
  CHIP_GAP, FLY_MS, LIFT_MS, captionOf, codeOf, domainOf, duration, findingsOf, isSaved, landingsOf, nextLine, outcomeOf, reasonText, siteLabel, sourceOf, visibleItems,
  type CardId, type FeedState, type Item, type Landing, type Source,
} from "./model.ts";

/*
  Live agent feed for the address check. Every row is a source the server is running right
  now: it types in with Searching, then shows Found / Nothing here / Failed with the real
  finding, the finding pops as a lemon chip and flies into the map or its result card, and
  a quieter line says why the run moves on. Laptop: the feed sits beside the map with the
  result tiles under it. Phone: the newest row rides on a sheet over the map.
*/

/** ms since the run began, ticking every frame while the run is live (no ticking once it settles). */
function useClock(runStart: number, live: boolean) {
  const [t, setT] = useState(() => performance.now() - runStart);
  useEffect(() => {
    if (!live) return;
    let raf = 0;
    const tick = () => {
      setT(performance.now() - runStart);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [runStart, live]);
  return live ? t : Number.POSITIVE_INFINITY;
}

/** Characters of `text` typed by t (typing starts at `from`). */
const typed = (text: string, from: number, t: number, reduced: boolean, cps = 55) =>
  reduced ? text : text.slice(0, Math.max(0, Math.floor(((t - from) / 1000) * cps)));

type FeedProps = {
  feed: FeedState;
  runStart: number;
  /** The clock runs until the run settles. */
  live: boolean;
  /** The server sent the report: no more rows will come. */
  complete: boolean;
  query: string;
  reduced: boolean;
  compact?: boolean;
};

export function LiveFeed({ feed, runStart, live, complete, query, reduced, compact }: FeedProps) {
  const { t, lang } = useLang();
  const now = useClock(runStart, live);
  const { done, pending } = visibleItems(feed.items, now);
  const finished = complete && pending.length === 0 && feed.items.every((i) => i.reveal !== undefined && now >= i.reveal);
  const box = useRef<HTMLOListElement>(null);

  // Keep the newest row in view, unless the reader scrolled up to look back.
  const pinned = useRef(true);
  const rows = done.length + pending.length;
  useEffect(() => {
    const el = box.current;
    if (el && !compact && pinned.current) el.scrollTop = el.scrollHeight;
  }, [rows, finished, compact]);
  const onScroll = () => {
    const el = box.current;
    if (el) pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  };

  // Newest pending row says who is working; the phone sheet shows one row: a fresh outcome, else the oldest search.
  const newest = [...pending].sort((a, b) => b.appear - a.appear)[0];
  const fresh = done.at(-1);
  const one = fresh && now - fresh.reveal! < 2600 ? fresh : (pending[0] ?? fresh);
  const list = compact ? (one ? [one] : []) : [...done, ...pending];
  // Between rows, the next source still to show says who is working.
  const working = newest ?? feed.items.find((i) => i.reveal === undefined || now < i.reveal);
  const head = finished ? t("feed.head.done") : working ? t(`feed.head.${sourceOf(codeOf(working))}`) : t("feed.head.starting");
  const total = complete ? feed.items.length : rows;

  return (
    <section
      aria-label={t("feed.label")}
      className={cx(
        "flex flex-col rounded-[var(--radius-surface)] border border-rule/80 shadow-card",
        compact ? "bg-sheet/95 backdrop-blur" : "h-full min-h-0 bg-sheet",
      )}
    >
      <header className={cx("flex items-center justify-between gap-3 border-b border-rule/70", compact ? "px-3 py-2" : "px-4 py-3")}>
        <p className="flex min-w-0 items-center gap-2 font-semibold">
          <span aria-hidden className="relative flex size-2.5 shrink-0">
            {!finished && <span className="absolute inline-flex size-full rounded-full bg-ok opacity-60 motion-safe:animate-ping" />}
            <span className={cx("relative inline-flex size-2.5 rounded-full", finished ? "bg-ink-2" : "bg-ok")} />
          </span>
          <span className="truncate">{head}</span>
        </p>
        {rows > 0 && (
          <p className="shrink-0 text-sm text-ink-2 tabular">
            {t("feed.progress").replace("{done}", String(done.length)).replace("{total}", String(total))}
          </p>
        )}
      </header>
      <ol ref={box} onScroll={onScroll} aria-live="polite" className={cx("relative overflow-y-auto", compact ? "px-3 pt-2.5" : "min-h-0 flex-1 px-4 py-3")}>
        {list.map((item, i) => (
          <FeedRow key={item.id} item={item} t={now} reduced={reduced} compact={compact} last={i === list.length - 1} query={query} />
        ))}
        {compact && !finished && one && pending.filter((p) => p !== one).length > 0 && (
          <li className="pb-2 pl-10 text-[13px] text-ink-2">{plural(t, lang, "feed.stillSearching", pending.filter((p) => p !== one).length)}</li>
        )}
        {finished && !compact && <Summary items={feed.items} />}
      </ol>
    </section>
  );
}

function Summary({ items }: { items: Item[] }) {
  const { t } = useLang();
  const by = (s: Source) => items.filter((i) => sourceOf(codeOf(i)) === s).length;
  return (
    <li className="mt-1 rounded-[var(--radius-control)] bg-paper px-3 py-2.5 text-[15px] motion-safe:animate-[card-in_420ms_var(--ease-out)]">
      {t("feed.summary").replace("{n}", String(items.length)).replace("{web}", String(by("string"))).replace("{city}", String(by("city"))).replace("{own}", String(by("lemonaid")))}
    </li>
  );
}

function FeedRow({ item, t, reduced, compact, last, query }: { item: Item; t: number; reduced: boolean; compact?: boolean; last: boolean; query: string }) {
  const { t: tr, lang } = useLang();
  const revealed = item.reveal !== undefined && t >= item.reveal;
  const outcome = revealed ? outcomeOf(item) : null;
  const caption = captionOf(tr, item, query);
  const shownCaption = typed(caption, item.appear + 150, t, reduced);
  const typing = shownCaption.length < caption.length;
  const findings = revealed ? findingsOf(tr, lang, item) : [];
  const next = revealed ? nextLine(tr, item) : "";
  const nextAt = (item.reveal ?? 0) + 520;
  const by = sourceOf(codeOf(item));
  return (
    <li className={cx("relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3", compact ? "pb-2" : "pb-4", "motion-safe:animate-[rise-in_360ms_var(--ease-out)]")}>
      {/* The thread between rows. */}
      {!last && <span aria-hidden className="absolute top-8 bottom-0 left-[0.8125rem] w-px bg-rule" />}
      <SiteChip domain={domainOf(item, query)} by={by} className="relative mt-0.5 size-7 text-sm" />
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 truncate font-semibold">{siteLabel(tr, item, query)}</span>
            {!compact && <ByTag by={by} />}
          </p>
          <StatusPill outcome={outcome} />
        </div>
        <p className="mt-0.5 text-[15px] leading-snug text-ink">
          {shownCaption}
          {typing && <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[2px] bg-ink motion-safe:animate-pulse" />}
        </p>
        {revealed && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 motion-safe:animate-[card-in_320ms_var(--ease-out)]">
            {findings.map((f, idx) => {
              const landed = reduced || t >= item.reveal! + LIFT_MS + idx * CHIP_GAP + FLY_MS;
              return (
                <span
                  key={idx}
                  data-finding={`${item.id}:${idx}`}
                  className={cx(
                    "inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-[14px] font-semibold transition-colors duration-500",
                    landed ? "border-rule bg-paper text-ink-2" : "border-lemon-deep bg-lemon text-ink motion-safe:animate-[pay-pop_420ms_var(--ease-out)]",
                  )}
                >
                  {landed && <Check aria-hidden className="size-3.5 shrink-0" />}
                  <span className="truncate">{f.text}</span>
                </span>
              );
            })}
            {outcome === "failed" && reasonText(tr, item.step?.reason) && <span className="text-[14px] font-medium text-ink-2">{reasonText(tr, item.step?.reason)}</span>}
            {isSaved(item.step) && <span className="text-[13px] font-medium text-ink-2">{tr(codeOf(item) === "listing" ? "addr.runlog.sample" : "addr.runlog.saved")}</span>}
            {!compact && !isSaved(item.step) && item.step && <span className="text-[13px] text-ink-2 tabular">{duration(tr, lang, item.step.ms)}</span>}
          </div>
        )}
        {next && t >= nextAt && (
          <p className="mt-1.5 flex items-start gap-1.5 text-[14px] leading-snug text-ink-2 italic">
            <CornerDownRight aria-hidden className="mt-0.5 size-3.5 shrink-0 not-italic" />
            <span>{typed(next, nextAt, t, reduced, 70)}</span>
          </p>
        )}
      </div>
    </li>
  );
}

/** Favicon-style chip: a letter for web sites, an icon for city records and our own data. No copied logos. */
function SiteChip({ domain, by, className }: { domain: string; by: Source; className?: string }) {
  const base = "inline-flex shrink-0 items-center justify-center rounded-[7px] font-bold leading-none";
  if (by === "city") return <span aria-hidden className={cx(base, "bg-ink text-white", className)}><Landmark className="size-[55%]" /></span>;
  if (by === "lemonaid") return <span aria-hidden className={cx(base, "bg-lemon text-ink", className)}><Citrus className="size-[55%]" /></span>;
  return (
    <span aria-hidden className={cx(base, "border border-ink/15 bg-lemon-soft text-ink", className)}>
      {domain.replace(/^www\./, "").charAt(0).toUpperCase()}
    </span>
  );
}

/** Who did the work: String on the open web, NYC Open Data, or LemonAid records. */
function ByTag({ by }: { by: Source }) {
  const { t } = useLang();
  if (by === "string") {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-lemon px-2 py-0.5 text-[13px] font-semibold text-ink">
        <Globe aria-hidden className="size-3.5" />
        {t("feed.by.string")}
      </span>
    );
  }
  return <span className="inline-flex shrink-0 items-center rounded-full border border-rule bg-paper px-2 py-0.5 text-[13px] font-semibold text-ink-2">{t(`feed.by.${by}`)}</span>;
}

function StatusPill({ outcome }: { outcome: ReturnType<typeof outcomeOf> }) {
  const { t } = useLang();
  const working = outcome === null;
  const tone = working ? "bg-info-tint text-info" : outcome === "found" ? "bg-ok-tint text-ok" : outcome === "empty" ? "border border-rule bg-paper text-ink-2" : "bg-wait-tint text-wait";
  const Icon = working ? LoaderCircle : outcome === "found" ? Check : outcome === "empty" ? Minus : CircleSlash;
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[13px] font-semibold whitespace-nowrap", tone)}>
      <Icon aria-hidden className={cx("size-3.5", working && "motion-safe:animate-spin")} />
      {t(`feed.status.${outcome ?? "searching"}`)}
    </span>
  );
}

const TILES: { id: Exclude<CardId, "map">; title: string; wide?: boolean }[] = [
  { id: "repairs", title: "addr.history.title" },
  { id: "scam", title: "addr.scam.title" },
  { id: "city", title: "addr.city.title" },
  { id: "rent", title: "addr.rent.building" },
  { id: "quotes", title: "addr.quotes.title", wide: true },
];

/**
 * The five result cards as tiles while the run is live: each finding appears when its chip
 * lands (data-card is the flight target). The full cards replace them once the run settles.
 */
export function ResultTiles({ feed, runStart, live, reduced }: { feed: FeedState; runStart: number; live: boolean; reduced: boolean }) {
  const { t, lang } = useLang();
  const now = useClock(runStart, live);
  const lands = useMemo(() => landingsOf(t, lang, feed.items), [t, lang, feed.items]);
  useFlights(lands, now, reduced, runStart);
  return (
    <ul className="grid grid-cols-2 gap-2.5" aria-label={t("addr.results")}>
      {TILES.map(({ id, title, wide }) => {
        const got = lands.filter((l) => l.card === id && (reduced || now >= l.land));
        const fresh = !reduced && got.some((l) => now - l.land < 650);
        return (
          <li
            key={id}
            data-card={id}
            className={cx(
              "min-w-0 rounded-[var(--radius-control)] border bg-sheet p-3 shadow-card transition-[background-color,border-color,box-shadow] duration-500",
              wide && "col-span-2",
              fresh ? "border-lemon-deep bg-lemon-soft shadow-[0_0_0_3px_var(--color-lemon)]" : "border-rule/80",
            )}
          >
            <p className="truncate text-[15px] font-semibold">{t(title)}</p>
            <div className="mt-1.5 space-y-1 text-[15px] leading-snug">
              {got.map((l) => (
                <p key={`${l.item.id}:${l.idx}`} className="motion-safe:animate-[card-in_380ms_var(--ease-out)]">{l.text}</p>
              ))}
              {!got.length && (
                <span aria-hidden className="block space-y-1.5 pt-1">
                  <span className="block h-2.5 w-4/5 rounded-full bg-rule/60 motion-safe:animate-pulse" />
                  <span className="block h-2.5 w-1/2 rounded-full bg-rule/45 motion-safe:animate-pulse" />
                </span>
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
}

/** First matching element actually on screen (the feed renders twice: phone sheet and laptop column). */
function visible(selector: string) {
  return [...document.querySelectorAll(selector)].find((el) => (el as HTMLElement).offsetParent !== null) ?? null;
}

/** Launches each chip from its feed row to its card when the clock passes its lift-off. Reduced motion never flies. */
function useFlights(lands: Landing[], t: number, reduced: boolean, runStart: number) {
  const launched = useRef(new Set<string>());
  useEffect(() => {
    launched.current = new Set();
  }, [runStart]);
  useEffect(() => {
    if (reduced || !Number.isFinite(t)) return;
    for (const l of lands) {
      const key = `${l.item.id}:${l.idx}`;
      if (launched.current.has(key) || t < l.lift || t >= l.land) continue;
      launched.current.add(key);
      const target = visible(`[data-card="${l.card}"]`);
      if (target) fly(l.text, visible(`[data-finding="${key}"]`), target, l.card === "map");
    }
  }, [t, lands, reduced]);
}

const FLY_CHIP =
  "pointer-events-none fixed z-50 max-w-[16rem] truncate rounded-full border border-lemon-deep bg-lemon px-3 py-1 text-[14px] font-semibold text-ink shadow-[0_8px_24px_rgba(20,33,61,0.18)]";

function fly(text: string, from: Element | null, to: Element, centre: boolean) {
  const tr = to.getBoundingClientRect();
  const fr = from?.getBoundingClientRect() ?? new DOMRect(tr.left, tr.top - 80, tr.width, 30);
  const el = document.createElement("div");
  el.className = FLY_CHIP;
  el.textContent = text;
  el.style.left = `${fr.left}px`;
  el.style.top = `${fr.top}px`;
  document.body.appendChild(el);
  const w = el.offsetWidth;
  // Cards: land on the title line. The map: land on the building in its centre.
  const dx = (centre ? tr.left + tr.width / 2 - w / 2 : tr.left + Math.min(16, tr.width / 2)) - fr.left;
  const dy = (centre ? tr.top + tr.height / 2 : tr.top + Math.min(tr.height / 2, 40)) - 14 - fr.top;
  const scale = centre ? 0.8 : Math.max(0.55, Math.min(1, tr.width / Math.max(w, 1)));
  const anim = el.animate(
    [
      { transform: "translate(0,0) scale(0.6)", opacity: 0 },
      { transform: "translate(0,-12px) scale(1.06)", opacity: 1, offset: 0.2 },
      { transform: `translate(${dx * 0.45}px, ${dy * 0.45 - 40}px) scale(1)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${dx}px, ${dy}px) scale(${scale})`, opacity: 0.15 },
    ],
    { duration: FLY_MS, easing: "cubic-bezier(0.45, 0, 0.2, 1)", fill: "forwards" },
  );
  anim.onfinish = () => el.remove();
  anim.oncancel = () => el.remove();
  setTimeout(() => el.remove(), FLY_MS + 200);
}

/** After the run: every source, who ran it, what it found and how long it took. Replaces the old "How we checked". */
export function RunList({ items, query }: { items: Item[]; query: string }) {
  const { t, lang } = useLang();
  if (!items.length) return null;
  const ordered = [...items].sort((a, b) => (a.reveal ?? 0) - (b.reveal ?? 0));
  return (
    <details className="rounded-[var(--radius-surface)] border border-rule/80 bg-sheet px-4 py-2 shadow-card motion-safe:animate-[card-in_420ms_var(--ease-out)]">
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 font-semibold">
        <Timer aria-hidden className="size-5" /> {t("addr.runlog")}
        <span className="font-normal text-ink-2">· {t("feed.progress").replace("{done}", String(items.length)).replace("{total}", String(items.length))}</span>
      </summary>
      <ul className="divide-y divide-rule pb-1">
        {ordered.map((item) => {
          const outcome = outcomeOf(item);
          const by = sourceOf(codeOf(item));
          const found = findingsOf(t, lang, item).map((f) => f.text).join(" · ");
          const saved = isSaved(item.step);
          const status = saved
            ? t(codeOf(item) === "listing" ? "addr.runlog.sample" : "addr.runlog.saved")
            : `${duration(t, lang, item.step?.ms ?? 0)}, ${reasonText(t, item.step?.reason) ?? t(`feed.status.${outcome ?? "failed"}`).toLowerCase()}`;
          return (
            <li key={item.id} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-start gap-x-3 py-2.5">
              <SiteChip domain={domainOf(item, query)} by={by} className="mt-0.5 size-6 text-[13px]" />
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">{siteLabel(t, item, query)}</span>
                  <ByTag by={by} />
                </p>
                {found && <p className="mt-0.5 text-[15px] text-ink-2">{found}</p>}
              </div>
              <span className={cx("pt-0.5 text-right text-[15px] whitespace-nowrap tabular", saved || outcome === "empty" ? "text-ink-2" : outcome === "found" ? "text-ok" : "text-wait")}>{status}</span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
