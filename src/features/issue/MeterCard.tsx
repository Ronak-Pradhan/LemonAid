import { useEffect, useState } from "react";
import type { AbatementEstimate, PublicIssue } from "@shared/contract";
import { Card, Figure, SkeletonLines } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { useLang } from "../../lib/i18n.tsx";
import { formatUsd } from "./time.ts";

/** F4 tenant side: estimated range from GET /api/abatement, counted from the letter date. */
export function MeterCard({ issue }: { issue: PublicIssue }) {
  const { lang, t } = useLang();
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
        <div className="space-y-2">
          <Figure
            size="md"
            mark={false}
            value={`${formatUsd(est.lowUsd, lang)} - ${formatUsd(est.highUsd, lang)}`}
            caption={`${est.days} ${t("issue.meter.days")}`}
          />
          <p className="text-sm text-ink-2">{t("issue.meter.label")}</p>
        </div>
      ) : failed ? (
        <p className="text-ink-2">{t("issue.meter.label")}</p>
      ) : (
        <SkeletonLines lines={2} label={t("issue.meter.title")} />
      )}
    </Card>
  );
}
