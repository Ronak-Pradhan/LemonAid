import type { PublicIssue } from "@shared/contract";
import { Badge, Card, Figure, StatusPill } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { elapsed, formatWhen, useNow } from "./time.ts";

/*
  The one bold element on the repair record. Elapsed time is computed here from
  noticeSentAt; when T10 ships ClockState (targetLabel, ifCitedText, nextAction)
  this card renders those strings instead of the local ones.
*/
export function ClockCard({ issue }: { issue: PublicIssue }) {
  const { lang, t } = useLang();
  const now = useNow();
  const attempt = Math.max(1, issue.attempts.length);
  return (
    <Card tone="record" className="space-y-4">
      {issue.noticeSentAt ? (
        <Figure value={elapsed(issue.noticeSentAt, now)} caption={`${t("issue.clock.since")} ${formatWhen(issue.noticeSentAt, lang)}`} />
      ) : (
        <p className="text-lg text-ink-2">{t("issue.clock.notSent")}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={issue.status} />
        <Badge>
          {t("issue.attempt")} {attempt}
        </Badge>
        <Badge kind="info">
          {t("issue.class")} {issue.hpdClass} {t("issue.ifCited")}
        </Badge>
      </div>
      <p className="text-sm text-ink-2">
        {t("issue.target")}: {t(`issue.target.${issue.hpdClass}`)}
      </p>
    </Card>
  );
}
