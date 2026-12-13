import { useCallback, useMemo, useState, type ReactNode } from "react";
import { CircleSlash, CornerDownRight, Lock, Search } from "lucide-react";
import { cx } from "../../../components/ui/index.ts";
import { ByTag, LabShell, ResultCards, SiteChip, StatusPill, useFlights } from "./parts.tsx";
import { initialTrace, landings, phaseAt, schedule, typed, usePlayback, useReduced, type Landing, type Phase, type Timed } from "./playback.ts";
import { TRACES, type RunTrace } from "./trace.ts";

/*
  Direction 2: browser in the browser. A small browser visits each source: the address
  bar types the domain, a generic skeleton of that kind of page appears (no copied
  logos), a lemon highlighter sweeps the bit String extracts and the fact lifts out
  into its card. A new tab opens for every source. City records are labelled as
  NYC Open Data, not as String browsing.
*/
export function Direction2() {
  const [id, setId] = useState<RunTrace["id"]>(initialTrace);
  const trace = TRACES[id];
  const sched = useMemo(() => schedule(trace), [trace]);
  const lands = useMemo(() => landings(sched), [sched]);
  const reduced = useReduced();
  const { t, replay, skip, done, run } = usePlayback(sched, id);
  const runKey = `${id}:${run}`;
  const source = useCallback((l: Landing) => document.querySelector(`[data-extract="${l.step.id}"]`), []);
  useFlights({ lands, t, reduced, runKey, source });

  const shown = sched.steps.filter((s) => t >= s.start);
  const cur = shown.at(-1);

  return (
    <LabShell n={2} trace={trace} onTrace={setId} t={t} end={sched.end} onReplay={replay} onSkip={skip} done={done}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <section aria-label="String's browser" className="overflow-hidden rounded-[var(--radius-surface)] border border-rule bg-sheet shadow-card">
          {/* Tabs stack up as String visits sources. */}
          <div className="flex items-end gap-1 overflow-hidden bg-paper px-2 pt-2">
            {shown.slice(-6).map((s, i, all) => (
              <span
                key={s.id}
                className={cx(
                  i < all.length - 3 && "hidden sm:flex",
                  "flex min-w-0 max-w-[11rem] flex-1 items-center gap-1.5 rounded-t-[10px] px-2.5 py-1.5 text-[13px] font-medium motion-safe:animate-[rise-in_300ms_var(--ease-out)]",
                  s === cur ? "bg-sheet text-ink" : "bg-rule/40 text-ink-2",
                )}
              >
                <SiteChip domain={s.domain} by={s.by} className="size-4 text-[10px]" />
                <span className="truncate">{s.site}</span>
              </span>
            ))}
            {!shown.length && <span className="h-8" />}
          </div>
          {/* Address bar. */}
          <div className="flex items-center gap-2 border-b border-rule/70 px-3 py-2">
            <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-paper px-3 py-1.5 text-[15px]">
              {cur?.by === "string" ? <Lock aria-hidden className="size-3.5 shrink-0 text-ink-2" /> : <Search aria-hidden className="size-3.5 shrink-0 text-ink-2" />}
              <span className="truncate">{cur ? typed(cur.by === "lemonaid" ? "LemonAid repair records" : cur.domain, cur.start, t, reduced, 40) : ""}</span>
            </div>
            {cur && <span className="hidden shrink-0 sm:inline"><ByTag by={cur.by} demo={cur.demo} /></span>}
          </div>
          {cur && phaseAt(cur, t) !== "result" && (
            <div aria-hidden className="h-0.5 bg-info/70" style={{ width: `${Math.min(100, ((t - cur.start) / (cur.tResult - cur.start)) * 100)}%` }} />
          )}
          <div className="relative h-[300px] overflow-hidden px-4 py-4 sm:h-[330px] sm:px-5">
            {cur && <Page key={cur.id + runKey} s={cur} t={t} phase={phaseAt(cur, t)} reduced={reduced} />}
          </div>
          {/* Status bar: what String is doing, then why it moves on. */}
          <footer className="flex min-h-12 items-center gap-2 border-t border-rule/70 bg-paper/60 px-3 py-2 text-[15px]">
            {cur && <StatusPill step={cur} phase={phaseAt(cur, t)} />}
            {cur && t >= cur.tNext && cur.next ? (
              <p className="flex min-w-0 items-start gap-1.5 text-ink-2 italic">
                <CornerDownRight aria-hidden className="mt-1 size-3.5 shrink-0" />
                <span>{typed(cur.next, cur.tNext, t, reduced, 70)}</span>
              </p>
            ) : (
              <p className="min-w-0 truncate text-ink-2">{cur ? (phaseAt(cur, t) === "result" ? cur.result : cur.caption) : "Starting"}</p>
            )}
          </footer>
        </section>
        <ResultCards trace={trace} lands={lands} t={t} done={done} className="grid-cols-2" />
      </div>
    </LabShell>
  );
}

/** Skeleton bar. */
function Bar({ w, className }: { w: string; className?: string }) {
  return <span aria-hidden className={cx("block h-2.5 rounded-full bg-rule/60", className)} style={{ width: w }} />;
}

/** The lemon highlighter: sweeps left to right over what String extracts. */
function Mark({ s, t, children, reduced, className }: { s: Timed; t: number; children: ReactNode; reduced: boolean; className?: string }) {
  const p = reduced ? (t >= s.tResult ? 1 : 0) : Math.max(0, Math.min(1, (t - (s.tResult - 500)) / 500));
  return (
    <span data-extract={s.id} className={cx("relative inline-block rounded-[4px] px-1", className)}>
      <span aria-hidden className="absolute inset-0 origin-left rounded-[4px] bg-lemon" style={{ transform: `scaleX(${p})` }} />
      <span className="relative">{children}</span>
    </span>
  );
}

function Page({ s, t, phase, reduced }: { s: Timed; t: number; phase: Phase; reduced: boolean }) {
  const loaded = phase !== "work1" || reduced;
  const fact = s.findings[0]?.text;
  const header = (
    <div className="mb-4 flex items-center gap-2">
      <SiteChip domain={s.domain} by={s.by} className="size-6 text-xs" />
      <span className="font-semibold">{s.by === "lemonaid" ? "LemonAid" : s.domain}</span>
      <span className="ml-auto flex gap-2"><Bar w="2.5rem" /><Bar w="2.5rem" /><Bar w="2.5rem" /></span>
    </div>
  );
  if (!loaded) {
    return (
      <div className="space-y-3 motion-safe:animate-pulse">
        {header}
        <Bar w="60%" className="h-4" />
        <Bar w="90%" /><Bar w="80%" /><Bar w="85%" />
      </div>
    );
  }
  if (phase === "result" && s.outcome === "failed") {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 text-center text-ink-2">
        <CircleSlash aria-hidden className="size-8" />
        <p className="font-semibold text-ink">{s.result}</p>
        <p className="text-[15px]">{s.domain}</p>
      </div>
    );
  }
  const empty = phase === "result" && s.outcome === "empty";
  const ev = s.evidence ?? [];

  // Search results page (web search) or record table (city data).
  return (
    <div className="space-y-3">
      {header}
      {s.action === "search" && (
        <div className="flex items-center gap-2 rounded-full border border-rule px-3 py-1.5 text-[14px] text-ink-2">
          <Search aria-hidden className="size-3.5 shrink-0" />
          <span className="truncate">{s.caption}</span>
        </div>
      )}
      {empty ? (
        <div className="rounded-[var(--radius-control)] border border-dashed border-rule-strong px-4 py-6 text-center text-ink-2">
          {s.result}
        </div>
      ) : s.by === "city" && ev.length > 1 ? (
        <table className="w-full text-left text-[13px] sm:text-[14px]">
          <tbody>
            {ev.map((row, i) => (
              <tr key={i} className="border-b border-rule/60">
                <td className="py-1.5 pr-2 text-ink-2 tabular whitespace-nowrap">{row.split("  ")[0]}</td>
                <td className="py-1.5 pr-2 font-semibold">{row.split("  ")[1]}</td>
                <td className="py-1.5 text-ink-2"><span className="line-clamp-1">{row.split("  ").slice(2).join(" ")}</span></td>
              </tr>
            ))}
            <tr><td colSpan={3} className="pt-3">{fact && <Mark s={s} t={t} reduced={reduced} className="font-semibold">{fact}</Mark>}</td></tr>
          </tbody>
        </table>
      ) : s.id === "rent" ? (
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="space-y-1.5 rounded-[8px] border border-rule/70 p-2">
              <span aria-hidden className="block h-10 rounded-[6px] bg-rule/40" />
              <Bar w="70%" className="bg-ink/25" />
              <Bar w="50%" />
            </div>
          ))}
          <div className="col-span-3 pt-1">{fact && <Mark s={s} t={t} reduced={reduced} className="font-semibold">{fact}</Mark>}</div>
        </div>
      ) : (
        <div className="space-y-3">
          {ev.length > 0 ? (
            ev.slice(0, 2).map((line, i) => (
              <p key={i} className={cx("text-[15px] leading-snug", i === 0 ? "font-semibold" : "text-ink-2")}>
                {s.findings[0]?.quote && i === ev.length - 1 ? <Mark s={s} t={t} reduced={reduced}>{`“${line}”`}</Mark> : line}
              </p>
            ))
          ) : (
            <>
              <Bar w="55%" className="h-4" />
              <div className="flex gap-2"><span aria-hidden className="block h-16 flex-1 rounded-[8px] bg-rule/40" /><span aria-hidden className="block h-16 flex-1 rounded-[8px] bg-rule/40" /></div>
              <Bar w="85%" /><Bar w="70%" />
            </>
          )}
          {fact && !s.findings[0]?.quote && <Mark s={s} t={t} reduced={reduced} className="font-semibold">{fact}</Mark>}
          <Bar w="80%" /><Bar w="60%" />
        </div>
      )}
    </div>
  );
}
