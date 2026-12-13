import { useEffect, useState } from "react";
import type { AbatementEstimate, PublicIssue } from "@shared/contract";
import { Card, Figure, SkeletonLines } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { useLang } from "../../lib/i18n.tsx";
import { formatNumber, pluralForm } from "../../lib/locale.ts";
import { clockStop, formatUsd, perDayUsd } from "./time.ts";
import { useCountUp } from "./useCountUp.ts";

/**
 * F4 tenant side: estimated range from GET /api/abatement, counted from the letter date.
 * It stops where the repair clock stops: paused at a fix waiting for the resident,
 * running again from the letter if they dispute it.
 */
export function MeterCard({ issue }: { issue: PublicIssue }) {
  const { t } = useLang();
  const [est, setEst] = useState<AbatementEstimate | null>(null);
  const [failed, setFailed] = useState(false);
  const rent = issue.monthlyRentUsd;
  const from = issue.noticeSentAt;
  const until = clockStop(issue);
  const stopped = until ? (issue.status === "fixed_pending" ? "paused" : "closed") : null;

  useEffect(() => {
    if (!rent || !from) return;
    let alive = true;
    const to = until ? `&to=${encodeURIComponent(until)}` : "";
    const load = () =>
      api<AbatementEstimate>(`/api/abatement?category=${issue.category}&rent=${rent}&from=${encodeURIComponent(from)}${to}`).then(
        (e) => alive && (setEst(e), setFailed(false)),
        () => alive && setFailed(true),
      );
    load();
    const id = until ? undefined : setInterval(load, 10 * 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [issue.category, rent, from, until]);

  return (
    <Card title={t("issue.meter.title")}>
      {!rent || !from ? (
        <p className="text-ink-2">{t("issue.meter.noRent")}</p>
      ) : est ? (
        <MeterBody est={est} rent={rent} stopped={stopped} />
      ) : failed ? (
        <p className="text-ink-2">{t("issue.meter.label")}</p>
      ) : (
        <SkeletonLines lines={2} label={t("issue.meter.title")} />
      )}
    </Card>
  );
}

/**
 * Day 0 shows the daily rate (never "$0 - $0"); after that the running range counts up, with the daily rate under it.
 * A stopped meter (fix waiting for the resident, or a closed record) says why instead of "more each day".
 */
function MeterBody({ est, rent, stopped }: { est: AbatementEstimate; rent: number; stopped: "paused" | "closed" | null }) {
  const { lang, t } = useLang();
  const low = useCountUp(est.lowUsd);
  const high = useCountUp(est.highUsd);
  const dayLow = formatUsd(perDayUsd(rent, est.lowPct), lang);
  const dayHigh = formatUsd(perDayUsd(rent, est.highPct), lang);
  const days = pluralForm(lang, est.days) === "one" ? "day" : "days";
  return (
    <div className="space-y-2">
      {est.days < 1 ? (
        <Figure size="md" mark={false} value={`${dayLow} - ${dayHigh}`} unit={t("issue.meter.perDay")} caption={t(stopped ? `issue.meter.${stopped}` : "issue.meter.startsTomorrow")} />
      ) : (
        <>
          <Figure
            size="md"
            mark={false}
            value={`${formatUsd(low, lang)} - ${formatUsd(high, lang)}`}
            caption={t(`issue.meter.${days}${stopped ? "ToFix" : ""}`).replace("{n}", formatNumber(est.days, lang))}
          />
          {stopped ? (
            <p className="font-semibold">{t(`issue.meter.${stopped}`)}</p>
          ) : (
            <p className="tabular font-semibold text-ok">
              {t("issue.meter.eachDay").replace("{range}", `${dayLow} - ${dayHigh}`)}
            </p>
          )}
        </>
      )}
      <p className="text-sm text-ink-2">{t("issue.meter.label")}</p>
    </div>
  );
}
