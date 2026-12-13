import { useEffect, useState } from "react";
import type { AbatementEstimate, PublicIssue } from "@shared/contract";
import { Card, Figure, SkeletonLines } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { useLang } from "../../lib/i18n.tsx";
import { formatUsd, perDayUsd } from "./time.ts";
import { useCountUp } from "./useCountUp.ts";

/** F4 tenant side: estimated range from GET /api/abatement, counted from the letter date. */
export function MeterCard({ issue }: { issue: PublicIssue }) {
  const { t } = useLang();
  const [est, setEst] = useState<AbatementEstimate | null>(null);
  const [failed, setFailed] = useState(false);
  const rent = issue.monthlyRentUsd;
  const from = issue.noticeSentAt;

  useEffect(() => {
    if (!rent || !from) return;
    let alive = true;
    const load = () =>
      api<AbatementEstimate>(`/api/abatement?category=${issue.category}&rent=${rent}&from=${encodeURIComponent(from)}`).then(
        (e) => alive && (setEst(e), setFailed(false)),
        () => alive && setFailed(true),
      );
    load();
    const id = setInterval(load, 10 * 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [issue.category, rent, from]);

  return (
    <Card title={t("issue.meter.title")}>
      {!rent || !from ? (
        <p className="text-ink-2">{t("issue.meter.noRent")}</p>
      ) : est ? (
        <MeterBody est={est} rent={rent} />
      ) : failed ? (
        <p className="text-ink-2">{t("issue.meter.label")}</p>
      ) : (
        <SkeletonLines lines={2} label={t("issue.meter.title")} />
      )}
    </Card>
  );
}

/** Day 0 shows the daily rate (never "$0 - $0"); after that the running range counts up, with the daily rate under it. */
function MeterBody({ est, rent }: { est: AbatementEstimate; rent: number }) {
  const { lang, t } = useLang();
  const low = useCountUp(est.lowUsd);
  const high = useCountUp(est.highUsd);
  const dayLow = formatUsd(perDayUsd(rent, est.lowPct), lang);
  const dayHigh = formatUsd(perDayUsd(rent, est.highPct), lang);
  return (
    <div className="space-y-2">
      {est.days < 1 ? (
        <Figure size="md" mark={false} value={`${dayLow} - ${dayHigh}`} unit={t("issue.meter.perDay")} caption={t("issue.meter.startsTomorrow")} />
      ) : (
        <>
          <Figure size="md" mark={false} value={`${formatUsd(low, lang)} - ${formatUsd(high, lang)}`} caption={`${est.days} ${t(est.days === 1 ? "issue.meter.day" : "issue.meter.days")}`} />
          <p className="tabular font-semibold text-ok">
            + {dayLow} - {dayHigh} {t("issue.meter.eachDay")}
          </p>
        </>
      )}
      <p className="text-sm text-ink-2">{t("issue.meter.label")}</p>
    </div>
  );
}
