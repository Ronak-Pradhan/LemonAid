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

/** Whole days, hours, minutes and seconds since `fromIso` (never negative). */
export function parts(fromIso: string, now: number) {
  const secs = Math.max(0, Math.floor((now - Date.parse(fromIso)) / 1000));
  return { d: Math.floor(secs / 86_400), h: Math.floor((secs % 86_400) / 3600), m: Math.floor((secs % 3600) / 60), s: secs % 60 };
}

/** "6 d 14 h", "3 h 12 min", "8 min": units spelled so "1m" can't be read as months. */
export function elapsed(fromIso: string, now: number) {
  const { d, h, m } = parts(fromIso, now);
  if (d > 0) return `${d} d ${h} h`;
  if (h > 0) return `${h} h ${m} min`;
  return `${m} min`;
}

/** Abatement per day, same math as the server: monthly rent * 12 / 365 * pct. */
export const perDayUsd = (monthlyRent: number, pct: number) => ((monthlyRent * 12) / 365) * (pct / 100);

export function formatWhen(iso: string, lang: string) {
  return new Intl.DateTimeFormat(lang, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function formatUsd(n: number, lang: string) {
  return new Intl.NumberFormat(`${lang}-US`, { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
}
