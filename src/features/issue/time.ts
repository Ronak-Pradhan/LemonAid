import { useEffect, useState } from "react";

/** Current time, re-rendered every `everyMs`. Status math stays on the server; this only moves the clock. */
export function useNow(everyMs = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs]);
  return now;
}

/** "6d 14h", "5h 12m", "8m". */
export function elapsed(fromIso: string, now: number) {
  const mins = Math.max(0, Math.floor((now - Date.parse(fromIso)) / 60_000));
  const d = Math.floor(mins / 1440);
  const h = Math.floor((mins % 1440) / 60);
  const m = mins % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function formatWhen(iso: string, lang: string) {
  return new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function formatUsd(n: number, lang: string) {
  return new Intl.NumberFormat(`${lang}-US`, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}
