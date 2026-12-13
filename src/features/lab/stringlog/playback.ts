import { useCallback, useEffect, useRef, useState } from "react";
import type { CardId, Finding, RunTrace, TraceStep } from "./trace.ts";

/** ?input=zillow opens the Zillow run (for sharing a link to one run). */
export const initialTrace = (): RunTrace["id"] =>
  typeof location !== "undefined" && new URLSearchParams(location.search).get("input") === "zillow" ? "zillow" : "address";

/*
  One clock for every prototype: the whole run is a pure function of t (ms since start),
  so Replay, Skip and reduced motion are trivial and every direction plays the same trace.
  Step durations follow the real ms of each source (slow sites feel slow), scaled so a run
  lasts 20-30 s.
*/

export const INTRO_MS = 700;
export const OUTRO_MS = 1600;
export const FLY_MS = 820;
const BASE_MS = 1500;
const BUDGET_MS = 25_000;

export type Phase = "hidden" | "work1" | "work2" | "result";

export type Timed = TraceStep & {
  start: number;
  dur: number;
  /** Second working phase (Reading). */
  t2: number;
  /** Result shows and findings lift off. */
  tResult: number;
  /** Why-next line appears. */
  tNext: number;
  end: number;
  index: number;
};

export type Schedule = { steps: Timed[]; end: number; runEnd: number };

export function schedule(trace: RunTrace): Schedule {
  const sum = trace.steps.reduce((a, s) => a + s.ms, 0) || 1;
  const extra = Math.max(0, BUDGET_MS - BASE_MS * trace.steps.length);
  let at = INTRO_MS;
  const steps = trace.steps.map((s, index) => {
    const dur = Math.round(BASE_MS + (extra * s.ms) / sum);
    const timed: Timed = {
      ...s, index, start: at, dur,
      t2: at + dur * 0.36,
      tResult: at + dur * 0.6,
      tNext: at + dur * 0.78,
      end: at + dur,
    };
    at += dur;
    return timed;
  });
  return { steps, runEnd: at, end: at + OUTRO_MS };
}

export function phaseAt(s: Timed, t: number): Phase {
  if (t < s.start) return "hidden";
  if (t < s.t2) return "work1";
  if (t < s.tResult) return "work2";
  return "result";
}

/** Searching -> Reading -> Found / Nothing here, worded by action. */
export function statusLabel(s: Timed, phase: Phase): string {
  if (phase === "work1") return s.action === "search" ? "Searching" : "Opening";
  if (phase === "work2") return "Reading";
  if (phase === "result") return s.outcome === "found" ? "Found" : s.outcome === "empty" ? "Nothing here" : "Did not load";
  return "";
}

export type Landing = Finding & { step: Timed; idx: number; lift: number; land: number };

/** Every finding with its lift-off and landing time (several findings of one step leave 260 ms apart). */
export function landings(sched: Schedule): Landing[] {
  return sched.steps.flatMap((step) =>
    step.findings.map((f, idx) => {
      const lift = step.tResult + 280 + idx * 260;
      return { ...f, step, idx, lift, land: lift + FLY_MS };
    }),
  );
}

export function cardFindings(all: Landing[], card: CardId, t: number) {
  return all.filter((l) => l.card === card && t >= l.land);
}

/** Characters of `text` typed by time t (typing starts at `from`). */
export function typed(text: string, from: number, t: number, reduced: boolean, cps = 55) {
  if (reduced) return text;
  const chars = Math.max(0, Math.floor(((t - from) / 1000) * cps));
  return text.slice(0, chars);
}

export function useReduced() {
  const query = typeof location !== "undefined" && new URLSearchParams(location.search).has("reduced");
  const [reduced, setReduced] = useState(() => query || matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    if (query) return;
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return reduced;
}

/** The clock. `at` (query ?at=ms) freezes it at a moment, for screenshots. */
export function usePlayback(sched: Schedule, runKey: string) {
  const frozen = typeof location !== "undefined" ? new URLSearchParams(location.search).get("at") : null;
  const [t, setT] = useState(frozen ? Number(frozen) : 0);
  const [run, setRun] = useState(0);
  const origin = useRef(0);
  const skipped = useRef(false);

  useEffect(() => {
    if (frozen) return;
    origin.current = performance.now();
    skipped.current = false;
    let raf = 0;
    const tick = () => {
      const now = skipped.current ? sched.end : performance.now() - origin.current;
      setT(Math.min(now, sched.end));
      if (now < sched.end) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [sched, run, runKey, frozen]);

  const replay = useCallback(() => {
    setT(0);
    setRun((r) => r + 1);
  }, []);
  const skip = useCallback(() => {
    skipped.current = true;
    origin.current = performance.now() - sched.end;
    setT(sched.end);
  }, [sched]);

  return { t, replay, skip, run, done: t >= sched.end };
}
