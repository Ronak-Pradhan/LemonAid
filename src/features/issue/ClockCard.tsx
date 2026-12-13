import type { PublicIssue } from "@shared/contract";
import { StatusPill } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { LiveClock } from "./LiveClock.tsx";
import { clockStop, formatWhen } from "./time.ts";

/*
  The one bold element on the repair record: a dark board with the clock ticking in lemon.
  When T10 ships ClockState (targetLabel, ifCitedText, nextAction) this card renders those strings.
*/
export function ClockCard({ issue }: { issue: PublicIssue }) {
  const { lang, t } = useLang();
  const attempt = Math.max(1, issue.attempts.length);
  const until = clockStop(issue);
  return (
    <section aria-labelledby="clock-title" className="relative overflow-hidden rounded-[var(--radius-surface)] bg-ink p-4 text-white sm:p-5">
      <div aria-hidden className="pointer-events-none absolute -top-28 -right-24 size-64 rounded-full bg-lemon/25 blur-3xl" />
      <div className="relative space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="clock-title" className="text-sm font-bold tracking-wider text-white/80 uppercase">
            {t("issue.clock.title")}
          </h2>
          <span className="rounded-[var(--radius-pill)] bg-white/10 px-2.5 py-1 text-sm font-semibold">
            {t("issue.attempt")} {attempt}
          </span>
        </div>
        {issue.noticeSentAt ? (
          <>
            <LiveClock from={issue.noticeSentAt} until={until} />
            <p className="text-white/80">
              {t("issue.clock.since")} {formatWhen(issue.noticeSentAt, lang)}
            </p>
            {issue.status === "fixed_pending" && until && <p className="font-semibold">{t("issue.clock.paused")}</p>}
          </>
        ) : (
          <p className="text-lg text-white/85">{t("issue.clock.notSent")}</p>
        )}
        <div className="flex flex-wrap items-center gap-2 border-t border-white/15 pt-4">
          <StatusPill status={issue.status} />
          <span className="text-sm text-white/80">
            {t("issue.class")} {issue.hpdClass} {t("issue.ifCited")}. {t("issue.target")}: {t(`issue.target.${issue.hpdClass}`)}
          </span>
        </div>
      </div>
    </section>
  );
}
