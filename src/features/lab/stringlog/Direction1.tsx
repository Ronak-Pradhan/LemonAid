import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, CornerDownRight } from "lucide-react";
import { cx } from "../../../components/ui/index.ts";
import { MapPanel } from "./MapPanel.tsx";
import { ByTag, LabShell, ResultCards, SiteChip, StatusPill, secs, useFlights } from "./parts.tsx";
import { initialTrace, landings, phaseAt, schedule, typed, usePlayback, useReduced, type Landing, type Schedule, type Timed } from "./playback.ts";
import { TRACES, type RunTrace } from "./trace.ts";

/*
  Direction 1: live agent feed. Laptop: the feed runs beside the map. Phone: the latest
  steps sit on a sheet over the map. Each step types in, its status moves Searching ->
  Reading -> Found / Nothing here, the finding pops as a chip and flies into its card,
  and a quieter line says why String moves on.
*/
export function Direction1() {
  const [id, setId] = useState<RunTrace["id"]>(initialTrace);
  const trace = TRACES[id];
  const sched = useMemo(() => schedule(trace), [trace]);
  const lands = useMemo(() => landings(sched), [sched]);
  const reduced = useReduced();
  const { t, replay, skip, done, run } = usePlayback(sched, id);
  const runKey = `${id}:${run}`;

  const source = useCallback((l: Landing) => visible(`[data-finding="${l.step.id}:${l.idx}"]`), []);
  useFlights({ lands, t, reduced, runKey, source });

  return (
    <LabShell n={1} trace={trace} onTrace={setId} t={t} end={sched.end} onReplay={replay} onSkip={skip} done={done}>
      <div className="space-y-3">
        <div className="grid gap-4 lg:h-[384px] lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <MapPanel trace={trace} sched={sched} t={t} reduced={reduced} className="h-[380px] lg:h-full">
            {/* Phone: the newest step on a sheet over the map. */}
            <div className="absolute inset-x-2 bottom-2 lg:hidden">
              <Feed key={runKey} sched={sched} t={t} reduced={reduced} trace={trace} compact />
            </div>
          </MapPanel>
          {/* Laptop: the feed runs beside the map, scrolling inside. */}
          <aside className="hidden min-h-0 lg:block">
            <Feed key={runKey} sched={sched} t={t} reduced={reduced} trace={trace} />
          </aside>
        </div>
        <ResultCards trace={trace} lands={lands} t={t} done={done} className="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6" />
      </div>
    </LabShell>
  );
}

/** First matching element that is actually on screen (the feed exists twice: phone sheet and laptop column). */
function visible(selector: string) {
  return [...document.querySelectorAll(selector)].find((el) => (el as HTMLElement).offsetParent !== null) ?? null;
}

function Feed({ sched, t, reduced, trace, compact }: { sched: Schedule; t: number; reduced: boolean; trace: RunTrace; compact?: boolean }) {
  const shown = sched.steps.filter((s) => t >= s.start);
  const list = compact ? shown.slice(-1) : shown;
  const box = useRef<HTMLOListElement>(null);
  const current = shown.at(-1);
  const finished = t >= sched.runEnd;
  const byString = trace.steps.filter((s) => s.by === "string").length;

  // Keep the newest step in view as it types in, unless the reader scrolled up to look back.
  const pinned = useRef(true);
  useEffect(() => {
    const el = box.current;
    if (el && !compact && pinned.current) el.scrollTop = el.scrollHeight;
  });
  const onScroll = () => {
    const el = box.current;
    if (el) pinned.current = el.scrollHeight - el.scrollTop - el.clientHeight < 48;
  };

  return (
    <section
      aria-label="String run"
      className={cx(
        "flex flex-col rounded-[var(--radius-surface)] border border-rule/80 shadow-card",
        compact ? "bg-sheet/95 backdrop-blur" : "h-full bg-sheet",
      )}
    >
      <header className={cx("flex items-center justify-between gap-3 border-b border-rule/70", compact ? "px-3 py-2" : "px-4 py-3")}>
        <p className="flex items-center gap-2 font-semibold">
          <span aria-hidden className="relative flex size-2.5">
            {!finished && <span className="absolute inline-flex size-full rounded-full bg-ok opacity-60 motion-safe:animate-ping" />}
            <span className={cx("relative inline-flex size-2.5 rounded-full", finished ? "bg-ink-2" : "bg-ok")} />
          </span>
          {finished ? "Run finished" : !current ? "Starting" : current.by === "string" ? "String is on the open web" : current.by === "city" ? "Reading NYC Open Data" : "Reading LemonAid records"}
        </p>
        <p className="text-sm text-ink-2 tabular">
          {current ? `Step ${current.index + 1} of ${sched.steps.length}` : "Starting"}
        </p>
      </header>
      <ol ref={box} onScroll={onScroll} aria-live="polite" className={cx("relative overflow-y-auto", compact ? "px-3 pt-2.5" : "min-h-0 flex-1 px-4 py-3")}>
        {list.map((s, i) => (
          <FeedItem key={s.id} s={s} t={t} reduced={reduced} compact={compact} last={i === list.length - 1} />
        ))}
        {finished && !compact && (
          <li className="mt-2 rounded-[var(--radius-control)] bg-paper px-3 py-2.5 text-[15px] motion-safe:animate-[card-in_420ms_var(--ease-out)]">
            Checked {trace.steps.length} sources: {byString} on the open web by String, {trace.steps.length - byString - (trace.steps.some((s) => s.by === "lemonaid") ? 1 : 0)} from NYC Open Data, plus LemonAid's own repair records.
          </li>
        )}
      </ol>
    </section>
  );
}

function FeedItem({ s, t, reduced, compact, last }: { s: Timed; t: number; reduced: boolean; compact?: boolean; last: boolean }) {
  const phase = phaseAt(s, t);
  const caption = typed(s.caption, s.start + 150, t, reduced);
  const typing = caption.length < s.caption.length;
  const result = phase === "result";
  const showNext = !!s.next && t >= s.tNext;
  const next = s.next ? typed(s.next, s.tNext, t, reduced, 70) : "";
  return (
    <li className={cx("relative grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-3", compact ? "pb-2" : "pb-4", "motion-safe:animate-[rise-in_360ms_var(--ease-out)]")}>
      {/* The thread between steps. */}
      {!last && <span aria-hidden className="absolute top-8 bottom-0 left-[0.8125rem] w-px bg-rule" />}
      <SiteChip domain={s.domain} by={s.by} className="relative mt-0.5 size-7 text-sm" />
      <div className="min-w-0">
        <div className="flex items-start justify-between gap-2">
          <p className="flex min-w-0 items-center gap-2">
            <span className="truncate font-semibold">{s.site}</span>
            {!compact && <span className="shrink-0"><ByTag by={s.by} demo={s.demo} /></span>}
          </p>
          <StatusPill step={s} phase={phase} />
        </div>
        <p className="mt-0.5 text-[15px] leading-snug text-ink">
          {caption}
          {typing && <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-[2px] translate-y-[2px] bg-ink motion-safe:animate-pulse" />}
        </p>
        {result && (
          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1.5 motion-safe:animate-[card-in_320ms_var(--ease-out)]">
            {s.findings.length ? (
              s.findings.map((f, idx) => (
                <span
                  key={idx}
                  data-finding={`${s.id}:${idx}`}
                  className={cx(
                    "inline-flex max-w-full items-center gap-1 rounded-full border px-2.5 py-0.5 text-[14px] font-semibold transition-colors duration-500",
                    t >= s.tResult + 280 + idx * 260 + 820 ? "border-rule bg-paper text-ink-2" : "border-lemon-deep bg-lemon text-ink motion-safe:animate-[pay-pop_420ms_var(--ease-out)]",
                  )}
                >
                  {t >= s.tResult + 280 + idx * 260 + 820 && <Check aria-hidden className="size-3.5 shrink-0" />}
                  <span className="truncate">{f.quote ? `“${f.text}”` : f.text}</span>
                </span>
              ))
            ) : (
              <span className="text-[14px] font-medium text-ink-2">{s.result}</span>
            )}
            {!compact && <span className="text-[13px] text-ink-2 tabular">{secs(s.ms)}</span>}
          </div>
        )}
        {showNext && (
          <p className="mt-1.5 flex items-start gap-1.5 text-[14px] leading-snug text-ink-2 italic">
            <CornerDownRight aria-hidden className="mt-0.5 size-3.5 shrink-0 not-italic" />
            <span>{next}</span>
          </p>
        )}
      </div>
    </li>
  );
}
