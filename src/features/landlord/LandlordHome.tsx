import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Building2, CalendarClock, ChevronRight, CreditCard, Inbox, LockKeyhole, Wrench } from "lucide-react";
import type { HpdClass, IssueResponse, PublicIssue } from "@shared/contract";
import { Badge, CATEGORY_ICON, Skeleton, cx } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { clockStop, formatUsd, formatWhen } from "../issue/time.ts";
import { fixedOnTime, savedRepairs, stageOf, type LandlordStage } from "./myRepairs.ts";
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

  const [tab, setTab] = useState<Tab>("repairs");
  const count = (st: LandlordStage) => rows?.filter((r) => stageOf(r.issue.status, r.issue.claimedAt) === st).length ?? 0;
  const done = rows?.map((r) => fixedOnTime(r.issue.noticeSentAt, clockStop(r.issue), r.issue.clock?.hpdClass ?? r.issue.hpdClass)).filter((x): x is boolean => x !== null) ?? [];
  const onTime = done.length ? Math.round((100 * done.filter(Boolean).length) / done.length) : null;

  return (
    <div className="pb-20 lg:grid lg:grid-cols-[220px_minmax(0,1fr)] lg:gap-8">
      {/* Laptop only: three places, nothing more. Phones get the list straight away. */}
      <nav aria-label={t("lh.title")} className="hidden lg:block">
        <ul className="sticky top-4 space-y-1 rounded-[var(--radius-surface)] border border-rule/80 bg-sheet p-2 shadow-card">
          {TABS.map(({ id, Icon }) => (
            <li key={id}>
              <button
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
                className={cx(
                  "flex min-h-11 w-full items-center gap-3 rounded-[var(--radius-control)] px-3 text-start font-semibold transition-colors duration-150",
                  tab === id ? "bg-ink text-white" : "text-ink-2 hover:bg-paper hover:text-ink",
                )}
              >
                <Icon aria-hidden className="size-5 shrink-0" /> {t(`lh.nav.${id}`)}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      <div className="mx-auto w-full max-w-2xl space-y-6 lg:mx-0 lg:max-w-none">
        <h1 className="text-3xl font-bold sm:text-4xl">{t(tab === "repairs" ? "lh.title" : `lh.nav.${tab}`)}</h1>

        {rows && rows.length > 0 && (
          <>
            {/* Phones: small chips. Laptops: four big numbers. */}
            <p className="flex flex-wrap gap-2 lg:hidden">
              {ORDER.filter((st) => count(st) > 0).map((st) => (
                <span key={st} className={cx("rounded-[var(--radius-pill)] px-3 py-1 text-sm font-semibold", STAGE_CLS[st])}>
                  {t(`lh.count.${st}`, { n: count(st) })}
                </span>
              ))}
            </p>
            <dl className="hidden gap-3 lg:grid lg:grid-cols-4">
              {(["new", "progress", "wait"] as const).map((st) => (
                <Stat key={st} label={t(`lh.s.${st}`)} value={String(count(st))} dot={STAGE_DOT[st]} />
              ))}
              <Stat label={t("lh.stat.onTime")} value={onTime === null ? "-" : `${onTime}%`} dot="bg-ok" hint={onTime === null ? t("lh.stat.noFixes") : undefined} />
            </dl>
          </>
        )}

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

        {rows && rows.length > 0 && tab === "repairs" && (
          <ul className="space-y-3">
            {rows.map(({ token, issue }) => (
              <li key={issue.id}>
                <RepairRow issue={issue} token={token} />
              </li>
            ))}
          </ul>
        )}
        {rows && rows.length > 0 && tab === "buildings" && <Buildings rows={rows} />}
        {rows && rows.length > 0 && tab === "payments" && <Payments rows={rows} />}

        <p className="text-sm text-ink-2">{t("lh.device")}</p>
      </div>
    </div>
  );
}

type Tab = "repairs" | "buildings" | "payments";
const TABS: { id: Tab; Icon: typeof Wrench }[] = [
  { id: "repairs", Icon: Wrench },
  { id: "buildings", Icon: Building2 },
  { id: "payments", Icon: CreditCard },
];
const STAGE_DOT: Record<LandlordStage, string> = { new: "bg-lemon", progress: "bg-info", wait: "bg-wait", done: "bg-ok" };

function Stat({ label, value, dot, hint }: { label: string; value: string; dot: string; hint?: string }) {
  return (
    <div className="rounded-[var(--radius-surface)] border border-rule/80 bg-sheet p-4 shadow-card">
      <dt className="flex items-center gap-2 text-sm font-medium text-ink-2">
        <span aria-hidden className={cx("size-2.5 rounded-full", dot)} /> {label}
      </dt>
      <dd className="tabular mt-2 text-4xl font-bold">{value}</dd>
      {hint && <dd className="mt-1 text-sm text-ink-2">{hint}</dd>}
    </div>
  );
}

/** One row per building: how many repairs are open there and how many were fixed. */
function Buildings({ rows }: { rows: Row[] }) {
  const { t } = useLandlordT();
  const by = new Map<string, Row[]>();
  for (const r of rows) by.set(r.issue.address, [...(by.get(r.issue.address) ?? []), r]);
  return (
    <ul className="space-y-3">
      {[...by.entries()].map(([address, list]) => {
        const open = list.filter((r) => stageOf(r.issue.status, r.issue.claimedAt) !== "done").length;
        const fixed = list.length - open;
        return (
          <li key={address} className="flex items-center gap-4 rounded-[var(--radius-surface)] border border-rule/80 bg-sheet p-4 shadow-card">
            <span className="grid size-12 shrink-0 place-items-center rounded-[var(--radius-control)] bg-paper">
              <Building2 aria-hidden className="size-6 text-ink-2" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-semibold break-words">
                <bdi>{address}</bdi>
              </span>
              <span className="mt-1 flex flex-wrap gap-2 text-sm">
                {open > 0 && <span className={cx("rounded-[var(--radius-pill)] px-2.5 py-0.5 font-semibold", STAGE_CLS.progress)}>{t("lh.b.open", { n: open })}</span>}
                {fixed > 0 && <span className={cx("rounded-[var(--radius-pill)] px-2.5 py-0.5 font-semibold", STAGE_CLS.done)}>{t("lh.b.fixed", { n: fixed })}</span>}
              </span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Payments booked through Bilt (prototype): held until the tenant confirms, then paid to the pro. */
function Payments({ rows }: { rows: Row[] }) {
  const { lang, t } = useLandlordT();
  const paid = rows.filter((r) => r.issue.payOnProof);
  return (
    <div className="space-y-3">
      <Badge kind="prototype" />
      {paid.length === 0 ? (
        <p className="rounded-[var(--radius-surface)] border border-dashed border-rule-strong bg-sheet p-6 text-ink-2">{t("lh.pay.none")}</p>
      ) : (
        <ul className="space-y-3">
          {paid.map(({ issue, token }) => {
            const p = issue.payOnProof!;
            return (
              <li key={issue.id}>
                <Link
                  to={`/l/${encodeURIComponent(issue.id)}?t=${encodeURIComponent(token)}`}
                  className="flex items-center gap-4 rounded-[var(--radius-surface)] border border-rule/80 bg-sheet p-4 shadow-card hover:border-ink/40"
                >
                  <span className={cx("grid size-12 shrink-0 place-items-center rounded-full", p.state === "released" ? STAGE_CLS.done : p.state === "held" ? STAGE_CLS.wait : "bg-paper text-ink-2")}>
                    <LockKeyhole aria-hidden className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{t(`pop.${p.state}`)}</span>
                    <span className="block truncate text-sm text-ink-2">
                      <bdi>{issue.address}</bdi>, {t("issue.apt")} <bdi>{issue.unit}</bdi>
                    </span>
                  </span>
                  {p.amountUsd !== undefined && <span className="tabular text-xl font-bold">{formatUsd(p.amountUsd, lang)}</span>}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      <p className="text-sm text-ink-2">{t("pop.badge")}</p>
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
