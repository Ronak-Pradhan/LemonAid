import { useLang } from "../../lib/i18n.tsx";
import { parts, useNow } from "./time.ts";

/**
 * Ticking days / hours / minutes / seconds board. role="timer" keeps screen readers
 * quiet while it ticks. With `until` (a closed record) it stands still at that moment.
 */
export function LiveClock({ from, until }: { from: string; until?: string }) {
  const { t } = useLang();
  const now = useNow(1000, !until);
  const p = parts(from, until ? Date.parse(until) : now);
  const cells: [number, string][] = [
    [p.d, "clock.d"],
    [p.h, "clock.h"],
    [p.m, "clock.m"],
    [p.s, "clock.s"],
  ];
  return (
    <div role="timer" aria-label={`${p.d} ${t("clock.d")}, ${p.h} ${t("clock.h")}`} className="grid grid-cols-4 gap-2">
      {cells.map(([v, k], i) => (
        <div key={k} aria-hidden className="rounded-[var(--radius-control)] bg-white/[0.07] px-1 pt-3 pb-2 text-center ring-1 ring-white/10">
          <span className="tabular block text-4xl font-extrabold leading-none text-lemon sm:text-5xl">{i === 0 ? v : String(v).padStart(2, "0")}</span>
          <span className="mt-2 block text-xs font-semibold tracking-wider text-white/75 uppercase">{t(k)}</span>
        </div>
      ))}
    </div>
  );
}
