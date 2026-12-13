import { useEffect, useState } from "react";
import { Link } from "react-router";
import { CalendarClock, ChevronRight, Inbox } from "lucide-react";
import type { HpdClass, IssueResponse, PublicIssue } from "@shared/contract";
import { CATEGORY_ICON, Skeleton, cx } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { formatWhen } from "../issue/time.ts";
import { savedRepairs, stageOf, type LandlordStage } from "./myRepairs.ts";
import { useLandlordT } from "./strings.ts";

const DAY = 24 * 3600_000;
const TARGET_DAYS: Record<HpdClass, number> = { C: 1, B: 7, A: 30 };
const ORDER: LandlordStage[] = ["new", "progress", "wait", "done"];

const STAGE_CLS: Record<LandlordStage, string> = {
  new: "bg-lemon text-ink",
  progress: "bg-info-tint text-info",
  wait: "bg-wait-tint text-wait",
  done: "bg-ok-tint text-ok",
};

type Row = { token: string; issue: PublicIssue };

/*
  /landlord: every repair this landlord has opened, newest work first. New ones on
  top, then in progress, waiting for the tenant, and fixed. Tap a row to handle it.
*/
export function LandlordHome() {
  const { t } = useLandlordT();
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let alive = true;
    const saved = savedRepairs();
    Promise.all(
      saved.map((r) =>
        api<IssueResponse>(`/api/issues/${encodeURIComponent(r.id)}?t=${encodeURIComponent(r.token)}`).then(
          (res) => (res.role === "landlord" ? { token: r.token, issue: res.issue } : null),
          () => null,
        ),
      ),
    ).then((all) => {
      if (!alive) return;
      const ok = all.filter((x): x is Row => x !== null);
      ok.sort((a, b) => ORDER.indexOf(stageOf(a.issue.status, a.issue.claimedAt)) - ORDER.indexOf(stageOf(b.issue.status, b.issue.claimedAt)));
      setRows(ok);
    });
    return () => {
      alive = false;
    };
  }, []);

  const counts = ORDER.map((s) => [s, rows?.filter((r) => stageOf(r.issue.status, r.issue.claimedAt) === s).length ?? 0] as const).filter(([, n]) => n > 0);

  return (
    <div className="mx-auto max-w-2xl space-y-6 pb-20">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold sm:text-4xl">{t("lh.title")}</h1>
        {rows && rows.length > 0 && (
          <p className="flex flex-wrap gap-2">
            {counts.map(([s, n]) => (
              <span key={s} className={cx("rounded-[var(--radius-pill)] px-3 py-1 text-sm font-semibold", STAGE_CLS[s])}>
                {t(`lh.count.${s}`, { n })}
              </span>
            ))}
          </p>
        )}
      </header>

      {rows === null && (
        <div className="space-y-3" aria-busy>
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-24 w-full" label={t("ll.loading")} />
          ))}
        </div>
      )}

      {rows && rows.length === 0 && (
        <div className="rounded-[var(--radius-surface)] border border-dashed border-rule-strong bg-sheet p-8 text-center">
          <Inbox aria-hidden className="mx-auto size-10 text-ink-2" />
          <p className="mt-3 text-lg font-semibold">{t("lh.empty.title")}</p>
          <p className="mt-1 text-ink-2">{t("lh.empty.body")}</p>
        </div>
      )}

      {rows && rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map(({ token, issue }) => (
            <li key={issue.id}>
              <RepairRow issue={issue} token={token} />
            </li>
          ))}
        </ul>
      )}

      <p className="text-sm text-ink-2">{t("lh.device")}</p>
    </div>
  );
}

function RepairRow({ issue, token }: Row) {
  const { lang, t } = useLandlordT();
  const stage = stageOf(issue.status, issue.claimedAt);
  const Icon = CATEGORY_ICON[issue.category];
  const first = issue.detected[0];
  const title = first ? (lang === issue.lang ? first.label : (first.label_en ?? first.label)) : t(`cat.${issue.category}`);
  const hpdClass = issue.clock?.hpdClass ?? issue.hpdClass;
  const due = issue.noticeSentAt && (stage === "new" || stage === "progress") ? new Date(Date.parse(issue.noticeSentAt) + TARGET_DAYS[hpdClass] * DAY).toISOString() : null;

  return (
    <Link
      to={`/l/${encodeURIComponent(issue.id)}?t=${encodeURIComponent(token)}`}
      className="flex items-center gap-4 rounded-[var(--radius-surface)] border border-rule/80 bg-sheet p-3 shadow-card transition-colors duration-150 hover:border-ink/40 sm:p-4"
    >
      {issue.beforePhotoUrl ? (
        <img src={issue.beforePhotoUrl} alt="" className="size-16 shrink-0 rounded-[var(--radius-control)] object-cover sm:size-20" />
      ) : (
        <span className="grid size-16 shrink-0 place-items-center rounded-[var(--radius-control)] bg-paper sm:size-20">
          <Icon aria-hidden className="size-7 text-ink-2" />
        </span>
      )}
      <span className="min-w-0 flex-1 space-y-1">
        <span className={cx("inline-block rounded-[var(--radius-pill)] px-2.5 py-0.5 text-sm font-semibold", STAGE_CLS[stage])}>{t(`lh.s.${stage}`)}</span>
        <span className="line-clamp-2 block text-lg leading-snug font-semibold">{title}</span>
        <span className="block truncate text-sm text-ink-2">
          <bdi>{issue.address}</bdi>, {t("issue.apt")} <bdi>{issue.unit}</bdi>
        </span>
        {due && (
          <span className="flex items-center gap-1.5 text-sm text-ink-2">
            <CalendarClock aria-hidden className="size-4 shrink-0" /> {t("lt.fixBy", { when: formatWhen(due, lang) })}
          </span>
        )}
      </span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-2 rtl:rotate-180" />
    </Link>
  );
}
