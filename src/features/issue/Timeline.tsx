import { Bot, Building, HardHat, User } from "lucide-react";
import type { IssueEvent, Party, PublicIssue } from "@shared/contract";
import { Card } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { PhotoPair } from "./Proof.tsx";
import { formatWhen } from "./time.ts";

const ACTOR_ICON: Record<Party | "system", typeof User> = { tenant: User, landlord: Building, pro: HardHat, system: Bot };

/** Attempts (with the pre-check result) and the event log, newest first. */
export function Timeline({ issue }: { issue: PublicIssue }) {
  const { lang, t } = useLang();
  const events: IssueEvent[] = [...issue.events].reverse();
  return (
    <div className="space-y-4">
      {issue.attempts.length > 0 && (
        <ol className="space-y-3">
          {[...issue.attempts].reverse().map((a) => (
            <li key={a.n}>
              <Card tone={a.outcome === "still_leaking" ? "alert" : a.precheck ? (a.precheck.pass ? "ok" : "alert") : "plain"} as="article">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold">
                    {t("issue.attempt")} {a.n}
                  </h3>
                  <span className="text-sm text-ink-2">{formatWhen(a.startedAt, lang)}</span>
                </div>
                {(a.afterPhotoUrl || a.precheck) && (
                  <div className="mt-3">
                    <PhotoPair before={issue.beforePhotoUrl || undefined} after={a.afterPhotoUrl} pass={a.precheck?.pass} />
                  </div>
                )}
                {a.precheck && (
                  <div className="mt-3">
                    <p className="font-semibold">{a.precheck.pass ? t("issue.precheck.pass") : t("issue.precheck.fail")}</p>
                    {a.precheck.reasons.length > 0 && (
                      <ul className="mt-1 list-disc pl-5">
                        {a.precheck.reasons.map((r) => (
                          <li key={r}>{r}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
                {a.outcome === "still_leaking" && <p className="mt-2 font-semibold text-alert">{t("issue.disputed")}</p>}
              </Card>
            </li>
          ))}
        </ol>
      )}
      <ol className="relative space-y-4 border-l-2 border-rule pl-6">
        {events.map((e, i) => {
          const Icon = ACTOR_ICON[e.actor] ?? Bot;
          return (
            <li key={`${e.at}-${i}`} className="relative">
              <span className="absolute top-0.5 -left-[37px] grid size-6 place-items-center rounded-full border-2 border-rule bg-sheet">
                <Icon aria-hidden className="size-3.5" />
              </span>
              <p>{e.text}</p>
              <p className="text-sm text-ink-2">
                <time dateTime={e.at}>{formatWhen(e.at, lang)}</time>
              </p>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
