import { Bot, Building, CircleCheck, CircleX, HardHat, Siren, User } from "lucide-react";
import type { Attempt, IssueEvent, LegacyActor, Party, PublicIssue } from "@shared/contract";
import { Badge, Card, cx } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { eventText } from "./eventText.ts";
import { precheckRows } from "./precheckRows.ts";
import { PhotoPair } from "./Proof.tsx";
import { formatWhen } from "./time.ts";
import { ViaAgent } from "./ViaAgent.tsx";

/** "pro": an old record's event by the landlord's pro. */
const ACTOR_ICON: Record<Party | "system" | LegacyActor, typeof User> = { tenant: User, landlord: Building, pro: HardHat, system: Bot };

/** Attempts (with the pre-check result) and the activity log, newest first. */
export function Timeline({ issue }: { issue: PublicIssue }) {
  const { lang, t } = useLang();
  const events: IssueEvent[] = [...issue.events].reverse();
  return (
    <div className="space-y-6">
      {issue.attempts.length > 0 && (
        <ol className="space-y-3">
          {[...issue.attempts].reverse().map((a) => (
            <li key={a.n}>
              <AttemptCard attempt={a} beforeUrl={issue.beforePhotoUrl} />
            </li>
          ))}
        </ol>
      )}
      {events.length > 0 && (
        <section aria-labelledby="activity" className="space-y-3">
          <h3 id="activity" className="text-xl font-bold">
            {t("issue.activity")}
          </h3>
          <ol className="relative ml-3 space-y-4 border-l-2 border-rule pl-6">
            {events.map((e, i) => {
              const Icon = ACTOR_ICON[e.actor] ?? Bot;
              return (
                <li key={`${e.at}-${i}`} className="relative">
                  <span className="absolute top-0.5 -left-[37px] grid size-6 place-items-center rounded-full border-2 border-rule bg-sheet">
                    <Icon aria-hidden className="size-3.5" />
                  </span>
                  <p>{eventText(e, issue, lang, t)}</p>
                  <ViaAgent event={e} t={t} />
                  <p className="text-sm text-ink-2">
                    <time dateTime={e.at}>{formatWhen(e.at, lang)}</time>
                  </p>
                </li>
              );
            })}
          </ol>
        </section>
      )}
    </div>
  );
}

/**
 * One attempt. The card's color is the photo check alone, so a fix that passed and
 * was later disputed stays green with its stamp; the dispute is its own red row.
 */
function AttemptCard({ attempt: a, beforeUrl }: { attempt: Attempt; beforeUrl: string }) {
  const { lang, t } = useLang();
  const check = a.precheck ? precheckRows(a.precheck, lang) : null;
  return (
    <Card tone={a.precheck ? (a.precheck.pass ? "ok" : "alert") : "plain"} as="article">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-bold">
          {t("issue.attempt")} {a.n}
        </h3>
        <span className="text-sm text-ink-2">{formatWhen(a.startedAt, lang)}</span>
      </div>
      {(a.afterPhotoUrl || a.precheck) && (
        <div className="mt-3">
          <PhotoPair before={beforeUrl || undefined} after={a.afterPhotoUrl} pass={a.precheck?.pass} />
        </div>
      )}
      {a.precheck && check && (
        <div className="mt-4">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{a.precheck.pass ? t("issue.precheck.pass") : t("issue.precheck.fail")}</p>
            {check.estimated && <Badge kind="estimated" />}
          </div>
          <ul className="mt-2 space-y-2">
            {check.rows.map((r) => {
              const Mark = r.ok ? CircleCheck : CircleX;
              const detail = r.detail ?? (r.detailKey ? t(r.detailKey) : "");
              return (
                <li key={r.check} className="flex items-start gap-2">
                  <Mark aria-hidden className={cx("mt-0.5 size-5 shrink-0", r.ok ? "text-ok" : "text-alert")} />
                  <span className="min-w-0">
                    <span className="sr-only">{r.ok ? t("check.yes") : t("check.no")}: </span>
                    <span className="font-semibold">{t(r.label)}</span>
                    {detail && <span className="block text-ink-2">{detail}</span>}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {a.outcome === "still_leaking" && (
        <p className="mt-4 flex items-start gap-2 rounded-[var(--radius-control)] border border-alert/40 bg-alert-tint px-3 py-2.5 font-semibold text-alert">
          <Siren aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t("issue.disputed")}
        </p>
      )}
    </Card>
  );
}
