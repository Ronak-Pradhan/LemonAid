import { useEffect, useState } from "react";
import type { PublicIssue } from "@shared/contract";
import type { Lang } from "../../lib/i18n.tsx";
import { formatCurrency, intlLocale } from "../../lib/locale.ts";

/** Current time, re-rendered every `everyMs` (not at all when `running` is false). Status math stays on the server; this only moves the clock. */
export function useNow(everyMs = 30_000, running = true) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(id);
  }, [everyMs, running]);
  return now;
}

/**
 * When the repair clock (and the abatement meter) stops: a closed record (confirmed
 * or not disputed) stops at the fix that closed it, the same moment the landlord view
 * shows. A fix waiting for the resident (fixed_pending) pauses at that fix; a dispute
 * starts the next attempt and the clock runs again from the letter. Open records keep
 * running (undefined).
 */
export function clockStop(issue: Pick<PublicIssue, "status" | "attempts" | "events">): string | undefined {
  if (issue.status === "fixed_pending") return issue.attempts.at(-1)?.fixedAt;
  if (issue.status !== "confirmed" && issue.status !== "not_disputed") return undefined;
  const fixedAt = issue.attempts.at(-1)?.fixedAt;
  if (fixedAt) return fixedAt;
  return issue.events.findLast((e) => e.kind === "attempt.confirmed" || e.kind === "attempt.not_disputed")?.at;
}

/** Whole days, hours, minutes and seconds since `fromIso` (never negative). */
export function parts(fromIso: string, now: number) {
  const secs = Math.max(0, Math.floor((now - Date.parse(fromIso)) / 1000));
  return { d: Math.floor(secs / 86_400), h: Math.floor((secs % 86_400) / 3600), m: Math.floor((secs % 3600) / 60), s: secs % 60 };
}

const UNDER_MINUTE: Record<Lang, string> = { en: "under 1 min", es: "menos de 1 min", zh: "不到 1 分钟", hi: "1 मिनट से कम", bn: "1 মিনিটের কম", ur: "1 منٹ سے کم" };

/**
 * "6 d 14 h", "3 h 12 min", "8 min": units spelled so "1m" can't be read as
 * months, and never "0 min" (under a minute says so). Other languages use their
 * own short units from Intl ("6天 14小时", "3 घं॰ 12 मि॰").
 */
export function elapsed(fromIso: string, now: number, lang = "en") {
  const { d, h, m } = parts(fromIso, now);
  const unit = (n: number, u: "day" | "hour" | "minute") =>
    lang === "en" ? `${n} ${{ day: "d", hour: "h", minute: "min" }[u]}` : new Intl.NumberFormat(intlLocale(lang), { style: "unit", unit: u, unitDisplay: "short" }).format(n);
  if (d > 0) return `${unit(d, "day")} ${unit(h, "hour")}`;
  if (h > 0) return `${unit(h, "hour")} ${unit(m, "minute")}`;
  if (m > 0) return unit(m, "minute");
  return UNDER_MINUTE[lang as Lang] ?? UNDER_MINUTE.en;
}

/** Abatement per day, same math as the server: monthly rent * 12 / 365 * pct. */
export const perDayUsd = (monthlyRent: number, pct: number) => ((monthlyRent * 12) / 365) * (pct / 100);

export function formatWhen(iso: string, lang: string) {
  return new Intl.DateTimeFormat(intlLocale(lang), { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(iso));
}

export function formatUsd(n: number, lang: string) {
  return formatCurrency(n, lang, 0);
}
