import { useEffect, useState, type ChangeEvent } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import {
  Bot,
  Building,
  ChevronDown,
  ChevronLeft,
  LockKeyhole,
  Timer,
  Camera,
  CalendarClock,
  Check,
  CircleCheck,
  CircleX,
  Copy,
  Handshake,
  HardHat,
  Link2Off,
  Radio,
  Share2,
  Siren,
  User,
} from "lucide-react";
import type { AbatementEstimate, Attempt, HpdClass, IssueResponse, Party, ProLinkResponse, PublicIssue } from "@shared/contract";
import { Badge, Button, CATEGORY_ICON, Card, Figure, SEVERITY_CLASS, Skeleton, SkeletonLines, StatusPill, cx } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { resizeImage } from "../../lib/resizeImage.ts";
import { useIssue } from "../../lib/useIssue.ts";
import { clockStop, formatUsd, formatWhen, parts, perDayUsd, useNow } from "../issue/time.ts";
import { formatNumber, pluralForm } from "../../lib/locale.ts";
import { eventText } from "../issue/eventText.ts";
import { ViaAgent } from "../issue/ViaAgent.tsx";
import { precheckRows, type CheckRow } from "../issue/precheckRows.ts";
import { LiveClock } from "../issue/LiveClock.tsx";
import { PhotoPair } from "../issue/Proof.tsx";
import { useCountUp } from "../issue/useCountUp.ts";
import { VerifiedBadge } from "../issue/VerifiedBadge.tsx";
import { ProofLink } from "../issue/ProofLink.tsx";
import { BookPro, bookedThisAttempt, tradeFor } from "./BookPro.tsx";
import { Checkout } from "./Checkout.tsx";
import { rememberRepair } from "./myRepairs.ts";
import { PayHold } from "./PayOnProof.tsx";
import { LANDLORD_PANELS } from "./slots.ts";
import { useLandlordT } from "./strings.ts";

const HOUR = 3600_000;
const DISPUTE_WINDOW_MS = 72 * HOUR;
/** Our response targets by HPD class (ours, never a legal deadline). Same as the tenant screen. */
const TARGET_DAYS: Record<HpdClass, number> = { C: 1, B: 7, A: 30 };

type Act = (action: string, body?: unknown) => Promise<unknown>;

const isClosed = (issue: PublicIssue) => issue.status === "confirmed" || issue.status === "not_disputed";

/** /l/:id?t=<landlordToken>: the landlord claims and fixes the repair. No account. */
export function LandlordScreen() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const { issue, role, error, act, refetch } = useIssue(id, token || undefined);
  const { t } = useLandlordT();
  const isLandlord = role === "landlord";

  // Remember every working landlord link on this device, for the "Your repairs" list.
  useEffect(() => {
    if (isLandlord && id && token) rememberRepair(id, token);
  }, [isLandlord, id, token]);

  if (!token || (error && !issue) || (role && role !== "landlord")) return <BadLink onRetry={token ? refetch : undefined} />;
  if (!issue || !role) {
    return (
      <div className="grid gap-6 lg:grid-cols-[1fr_400px]" aria-busy>
        <div className="space-y-4">
          <Skeleton className="h-10 w-2/3" label={t("ll.loading")} />
          <SkeletonLines lines={4} label={t("ll.loading")} />
        </div>
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }
  return <LandlordView issue={issue} token={token} act={act} refetch={refetch} />;
}

function BadLink({ onRetry }: { onRetry?: () => void }) {
  const { t } = useLandlordT();
  return (
    <div className="mx-auto max-w-xl py-6 sm:py-12">
      <Card tone="alert" as="section" aria-labelledby="bad-link">
        <div className="flex items-start gap-3">
          <Link2Off aria-hidden className="mt-1 size-6 shrink-0 text-alert" />
          <div className="space-y-2">
            <h1 id="bad-link" className="text-2xl font-bold">{t("ll.badLink.title")}</h1>
            <p>{t("ll.badLink.body")}</p>
            {onRetry && (
              <Button variant="secondary" className="mt-2" onClick={onRetry}>
                {t("ll.retry")}
              </Button>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

type ViewProps = { issue: PublicIssue; token: string; act: Act; refetch: () => Promise<void> };

/*
  The landlord screen, built for a busy owner on a phone who may not read English
  well: one task card with the tenant's photo, the deadline, a live timer and ONE
  big button for the next step. Everything else (the full clock, the cost estimate,
  licensed pros, the record and its history) sits behind "More details".
*/
function LandlordView({ issue, token, act, refetch }: ViewProps) {
  const { t } = useLandlordT();
  const Icon = CATEGORY_ICON[issue.category];
  const closed = isClosed(issue);
  const working = !!issue.claimedAt && !closed;
  const { stopgap: Stopgap, register: Register } = LANDLORD_PANELS;

  return (
    // Bottom padding keeps the last rows clear of the fixed "Powered by Netlify" badge (bottom right).
    <div className="mx-auto max-w-2xl space-y-5 pb-20">
      <Link to="/landlord" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-ink underline decoration-rule-strong underline-offset-4 hover:decoration-ink">
        <ChevronLeft aria-hidden className="size-5 rtl:rotate-180" /> {t("lh.back")}
      </Link>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
        <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
          <Building aria-hidden className="size-5" /> {t("ll.role")}
        </span>
        <span aria-hidden className="text-rule-strong">|</span>
        <span className="inline-flex items-center gap-1.5">
          <Icon aria-hidden className="size-5" /> {t(`cat.${issue.category}`)}
        </span>
        <span className="inline-flex items-center gap-1 text-sm">
          <Radio aria-hidden className="size-4 text-ok" /> {t("issue.live")}
        </span>
        {issue.demo && <Badge kind="demo" />}
      </div>

      <TaskCard issue={issue} token={token} act={act} refetch={refetch} />

      {working && Stopgap && <Stopgap issue={issue} token={token} act={act} />}

      <details className="group rounded-[var(--radius-surface)] border border-rule/80 bg-sheet shadow-card">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <span>
            <span className="block font-semibold">{t("lt.more")}</span>
            <span className="block text-sm text-ink-2">{t("lt.more.sub")}</span>
          </span>
          <ChevronDown aria-hidden className="size-5 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="space-y-4 border-t border-rule px-3 py-4 sm:px-4">
          <ClockPanel issue={issue} />
          <Exposure issue={issue} />
          {working && <BookPro issue={issue} act={act} />}
          {!working && issue.payOnProof && (
            <Card as="section" aria-label={t("pop.title")}>
              <PayHold hold={issue.payOnProof} />
            </Card>
          )}
          {Register && <Register issue={issue} token={token} act={act} />}
          <ProofLink issueId={issue.id} />
          <Reported issue={issue} />
          <Attempts issue={issue} />
          <Activity issue={issue} />
        </div>
      </details>
    </div>
  );
}

/** "2 days 4 hours" (or "3 hours 12 min" under a day): short enough to read at a glance. */
function useElapsed(from: string | undefined, until: string | undefined): string {
  const { t } = useLandlordT();
  const now = useNow(30_000, !until);
  if (!from) return "";
  const p = parts(from, until ? Date.parse(until) : now);
  return p.d > 0 ? `${p.d} ${t("clock.d")} ${p.h} ${t("clock.h")}` : `${p.h} ${t("clock.h")} ${p.m} ${t("clock.m")}`;
}

const STEP_KEYS = ["lt.step.claim", "lt.step.book", "lt.step.photo", "lt.step.confirm"] as const;

/** Where the repair is: 0 say yes, 1 get a pro, 2 photo of the fix, 3 tenant confirms, 4 done. */
function stepOf(issue: PublicIssue, booked: boolean): number {
  if (isClosed(issue)) return 4;
  if (issue.status === "fixed_pending") return 3;
  if (!issue.claimedAt) return 0;
  return booked ? 2 : 1;
}

function Steps({ at }: { at: number }) {
  const { t } = useLandlordT();
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label={t("step.label")}>
      {STEP_KEYS.map((k, i) => {
        const done = i < at;
        const now = i === at;
        return (
          <li key={k} aria-current={now ? "step" : undefined} className="space-y-1.5">
            <span aria-hidden className={cx("block h-1.5 rounded-full", done ? "bg-ok" : now ? "bg-ink" : "bg-rule")} />
            <span className={cx("block text-xs leading-tight sm:text-sm", now ? "font-semibold text-ink" : done ? "text-ok" : "text-ink-2")}>
              {done && <Check aria-hidden className="me-0.5 inline size-3.5" />}
              {t(k)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function TaskCard({ issue, token, act, refetch }: ViewProps) {
  const { lang, t } = useLandlordT();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const [checkout, setCheckout] = useState(0); // 0 closed; a new number opens a fresh sheet
  const now = useNow();

  const current = issue.attempts.at(-1);
  const previous = issue.attempts.at(-2);
  const rejected = current?.precheck && !current.precheck.pass ? current.precheck : null;
  const booked = bookedThisAttempt(issue).length > 0;
  const closed = isClosed(issue);
  const at = stepOf(issue, booked);
  const canUpload = !!current && !current.fixedAt && !current.outcome && !closed;
  const trade = tradeFor(issue.category);

  const sameLang = lang === issue.lang;
  const first = issue.detected[0];
  const title = first ? (sameLang ? first.label : (first.label_en ?? first.label)) : t(`cat.${issue.category}`);

  const hpdClass = issue.clock?.hpdClass ?? issue.hpdClass;
  const due = issue.noticeSentAt ? Date.parse(issue.noticeSentAt) + TARGET_DAYS[hpdClass] * 24 * HOUR : null;
  const showDue = due !== null && !closed && issue.status !== "fixed_pending";
  const overdue = showDue && now > due!;
  const stop = clockStop(issue);
  const elapsed = useElapsed(issue.noticeSentAt, stop);
  const waitUntil = issue.status === "fixed_pending" && current?.fixedAt ? new Date(Date.parse(current.fixedAt) + DISPUTE_WINDOW_MS).toISOString() : null;

  async function claim() {
    setBusy("claim");
    setErr("");
    try {
      await act("claim");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // the same button can take another photo
    if (!file) return;
    // lastModified is when the camera took it; an old gallery photo fails the freshness check.
    const capturedAt = new Date(file.lastModified || Date.now()).toISOString();
    setBusy("photo");
    setErr("");
    try {
      const photo = await resizeImage(file, 1600);
      const form = new FormData();
      form.append("image", photo, "after.jpg");
      form.append("capturedAt", capturedAt);
      await api<IssueResponse>(`/api/issues/${encodeURIComponent(issue.id)}/after-photo?t=${encodeURIComponent(token)}`, { method: "POST", body: form });
      await refetch();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  return (
    <section aria-labelledby="task-title" className="overflow-hidden rounded-[var(--radius-surface)] border border-rule/80 bg-sheet shadow-card">
      {issue.beforePhotoUrl && (
        <figure className="relative">
          <img src={issue.beforePhotoUrl} alt={t("issue.before")} className="aspect-[16/10] max-h-[340px] w-full bg-paper object-cover" />
          <figcaption className="absolute start-3 top-3 rounded-md bg-ink/85 px-2 py-0.5 text-sm font-semibold text-white">{t("lt.photoBy")}</figcaption>
        </figure>
      )}

      <div className="space-y-5 p-5 sm:p-6">
        <div className="space-y-1">
          <h1 id="task-title" className="text-2xl font-bold break-words sm:text-3xl">
            {title}
          </h1>
          <p className="text-ink-2 break-words">
            <bdi>{issue.address}</bdi>, {t("issue.apt")} <bdi>{issue.unit}</bdi>
          </p>
        </div>

        {(showDue || elapsed) && (
          <div className="flex flex-wrap gap-2">
            {showDue && (
              <span
                className={cx(
                  "inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-pill)] px-3 font-semibold",
                  overdue ? "bg-alert-tint text-alert" : "bg-lemon-soft text-ink",
                )}
              >
                <CalendarClock aria-hidden className="size-5 shrink-0" />
                {t(overdue ? "lt.overdue" : "lt.fixBy", { when: formatWhen(new Date(due!).toISOString(), lang) })}
              </span>
            )}
            {elapsed && (
              <span role="timer" className="tabular inline-flex min-h-10 items-center gap-2 rounded-[var(--radius-pill)] bg-paper px-3 text-ink-2">
                <Timer aria-hidden className="size-5 shrink-0" />
                {t(stop ? "lt.fixedIn" : "lt.openFor", { time: elapsed })}
              </span>
            )}
          </div>
        )}

        <Steps at={at} />

        {/* The one action for this step. */}
        {at === 0 && (
          <div className="space-y-2">
            <Button size="lg" block icon={<Handshake aria-hidden className="size-5" />} loading={busy === "claim"} onClick={claim}>
              {t("lt.claim")}
            </Button>
            <p className="text-center text-sm text-ink-2">{t("lt.claim.sub")}</p>
          </div>
        )}

        {canUpload && issue.claimedAt && (
          <div className="space-y-4">
            {previous?.outcome === "still_leaking" && !current.afterPhotoUrl && (
              <p className="rounded-[var(--radius-control)] bg-alert-tint p-3 font-semibold text-alert">{t("ll.retryAttempt", { n: previous.n, m: current.n })}</p>
            )}
            {issue.status === "escalated" && <p className="text-ink-2">{t("ll.escalated.body")}</p>}
            {rejected && (
              <div className="rounded-[var(--radius-control)] bg-alert-tint p-3 text-alert" role="status">
                <p className="flex items-center gap-2 font-semibold">
                  <CircleX aria-hidden className="size-5 shrink-0" /> {t("ll.rejected")}
                </p>
                <ul className="mt-2 space-y-2">
                  {precheckRows(rejected, lang)
                    .rows.filter((r) => !r.ok)
                    .map((r) => (
                      <CheckLine key={r.check} row={r} />
                    ))}
                </ul>
              </div>
            )}

            {!booked && !rejected ? (
              <>
                <div className="space-y-2">
                  <Button size="lg" block icon={<HardHat aria-hidden className="size-5" />} onClick={() => setCheckout((n) => n + 1)}>
                    {t(`lt.book.${trade}`)}
                  </Button>
                  <p className="text-center text-sm text-ink-2">{t("lt.book.sub")}</p>
                </div>
                <div className="flex items-center gap-3 text-sm text-ink-2" aria-hidden>
                  <span className="h-px flex-1 bg-rule" />
                  {t("lt.self")}
                  <span className="h-px flex-1 bg-rule" />
                </div>
                <PhotoButton busy={busy === "photo"} again={false} onChange={onPhoto} quiet />
              </>
            ) : (
              <>
                {booked && (
                  <p className="flex items-start gap-2 rounded-[var(--radius-control)] bg-ok-tint p-3 text-ok">
                    <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
                    <span>
                      <span className="block font-semibold">{t("lt.booked")}</span>
                      {issue.payOnProof?.state === "held" && (
                        <span className="mt-0.5 flex items-center gap-1.5 text-sm text-ink-2">
                          <LockKeyhole aria-hidden className="size-4 shrink-0" /> {t("lt.paysAfter")}
                        </span>
                      )}
                    </span>
                  </p>
                )}
                <div className="space-y-2">
                  <PhotoButton busy={busy === "photo"} again={!!rejected} onChange={onPhoto} />
                  <p className="text-center text-sm text-ink-2">{t("lt.photo.sub")}</p>
                </div>
              </>
            )}

            <details className="rounded-[var(--radius-control)] border border-rule">
              <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-sm font-medium text-ink-2">
                <HardHat aria-hidden className="size-4 shrink-0" /> {t("lt.ownPro")}
              </summary>
              <div className="border-t border-rule p-3">
                <ProLink issueId={issue.id} token={token} />
              </div>
            </details>
          </div>
        )}

        {waitUntil && (
          <div className="rounded-[var(--radius-control)] bg-wait-tint p-4">
            <p className="font-semibold">{t("lt.wait.title")}</p>
            <p className="mt-1 text-ink-2">{t("lt.wait.body", { when: formatWhen(waitUntil, lang) })}</p>
          </div>
        )}

        {issue.status === "confirmed" && (
          <div className="space-y-3 rounded-[var(--radius-control)] bg-ok-tint p-4 text-ok">
            <p className="flex items-start gap-2 text-lg font-bold">
              <CircleCheck aria-hidden className="mt-1 size-5 shrink-0" /> {t("lt.done.title")}
            </p>
            <p className="text-ink">{t("lt.done.body")}</p>
            <VerifiedBadge resident={issue.verifiedResident} />
          </div>
        )}
        {issue.status === "not_disputed" && <p className="rounded-[var(--radius-control)] bg-paper p-4">{t("ll.not_disputed.body")}</p>}

        {err && (
          <p role="alert" className="text-alert">
            {err}
          </p>
        )}
      </div>

      {checkout > 0 && (
        <Checkout key={checkout} open onClose={() => setCheckout(0)} issue={issue} trade={trade} pro={null} act={act} />
      )}
    </section>
  );
}

/*
  The tenant's dark clock board (ClockCard look, LiveClock digits), worded for the
  landlord. A closed record stops the clock at the fix that closed it.
*/
function ClockPanel({ issue }: { issue: PublicIssue }) {
  const { lang, t } = useLandlordT();
  const now = useNow();
  const clock = issue.clock; // T10, computed by the server
  const hpdClass = clock?.hpdClass ?? issue.hpdClass;
  const attempt = Math.max(1, clock?.attempts ?? issue.attempts.length);
  const closed = isClosed(issue);
  const due = issue.noticeSentAt ? Date.parse(issue.noticeSentAt) + TARGET_DAYS[hpdClass] * 24 * HOUR : null;
  const showDue = due !== null && !closed && issue.status !== "fixed_pending";
  const overdue = showDue && now > due;
  const stop = clockStop(issue);
  const paused = issue.status === "fixed_pending" && Boolean(stop);

  return (
    <section aria-labelledby="ll-clock-title" className="relative overflow-hidden rounded-[var(--radius-surface)] bg-ink p-4 text-white sm:p-5">
      <div aria-hidden className="pointer-events-none absolute -top-28 -right-24 size-64 rounded-full bg-lemon/25 blur-3xl" />
      <div className="relative space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 id="ll-clock-title" className="font-bold text-white/85">
            {t("issue.clock.title")}
          </h2>
          <span className="rounded-[var(--radius-pill)] bg-white/10 px-2.5 py-1 text-sm font-semibold">
            {t("issue.attempt")} {attempt}
          </span>
        </div>
        {!issue.noticeSentAt ? (
          <p className="text-lg text-white/85">{t("ll.clock.notSent")}</p>
        ) : (
          <>
            <LiveClock from={issue.noticeSentAt} until={stop} />
            <p className="text-white/80">{stop ? t("ll.clock.fixedIn") : t("ll.clock.since", { when: formatWhen(issue.noticeSentAt, lang) })}</p>
            {paused && <p className="font-semibold">{t("ll.clock.paused")}</p>}
          </>
        )}
        <div className="space-y-3 border-t border-white/15 pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={issue.status} label={issue.status === "claimed" || issue.status === "escalated" ? t(`ll.status.${issue.status}`) : undefined} />
            <span className="inline-flex min-h-8 items-center rounded-[var(--radius-pill)] bg-white/10 px-3 text-sm font-semibold">
              {t("issue.class")} {hpdClass} {t("issue.ifCited")}
            </span>
          </div>
          {showDue && (
            <p className={cx("flex items-start gap-2", overdue ? "font-semibold text-white" : "text-white/80")}>
              <CalendarClock aria-hidden className={cx("mt-0.5 size-5 shrink-0", overdue && "text-lemon")} />
              <span>{t(overdue ? "ll.overdueLine" : "ll.dueLine", { when: formatWhen(new Date(due!).toISOString(), lang) })}</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

function PhotoButton({ busy, again, onChange, quiet }: { busy: boolean; again: boolean; onChange: (e: ChangeEvent<HTMLInputElement>) => void; quiet?: boolean }) {
  const { t } = useLandlordT();
  return (
    <label
      className={cx(
        "inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-button)] px-6 font-semibold",
        quiet ? "min-h-12 border border-rule-strong bg-sheet text-ink hover:bg-paper" : "min-h-14 bg-ink text-lg text-white hover:bg-[#22325a]",
        "transition-colors duration-150 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-info",
        busy && "pointer-events-none opacity-55",
      )}
    >
      {busy ? <Spinner /> : <Camera aria-hidden className="size-5" />}
      <span>{busy ? t("ll.uploading") : again ? t("ll.uploadAgain") : t("lt.photo")}</span>
      <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={onChange} />
      <span aria-live="polite" className="sr-only">
        {busy ? t("ll.uploading") : ""}
      </span>
    </label>
  );
}

function Spinner() {
  return <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-current/30 border-t-current" />;
}

/** The pro's job link, fetched with the landlord token (never shown to the resident). */
function ProLink({ issueId, token }: { issueId: string; token: string }) {
  const { t } = useLandlordT();
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    api<ProLinkResponse>(`/api/issues/${encodeURIComponent(issueId)}/pro-link?t=${encodeURIComponent(token)}`).then(
      (r) => alive && setUrl(new URL(r.proUrl, location.origin).toString()),
      () => alive && setUrl(null),
    );
    return () => {
      alive = false;
    };
  }, [issueId, token]);

  if (!url) return null;
  const canShare = typeof navigator.share === "function";
  return (
    <div className="space-y-3">
      <div className="flex items-start gap-3">
        <HardHat aria-hidden className="mt-0.5 size-5 shrink-0 text-ink-2" />
        <div>
          <p className="font-semibold">{t("ll.pro.title")}</p>
          <p className="text-ink-2">{t("ll.pro.body")}</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          className="flex-auto whitespace-nowrap"
          icon={copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
          onClick={() => navigator.clipboard?.writeText(url).then(() => setCopied(true))}
        >
          {copied ? t("ll.pro.copied") : t("ll.pro.copy")}
        </Button>
        {canShare && (
          <Button variant="secondary" className="flex-auto whitespace-nowrap" icon={<Share2 aria-hidden className="size-5" />} onClick={() => navigator.share({ url }).catch(() => {})}>
            {t("ll.pro.share")}
          </Button>
        )}
      </div>
    </div>
  );
}

/** F4 landlord side: the tenant's abatement estimate (same figure as the tenant's meter), framed as exposure. */
function Exposure({ issue }: { issue: PublicIssue }) {
  const { t } = useLandlordT();
  const [est, setEst] = useState<AbatementEstimate | null>(null);
  const [failed, setFailed] = useState(false);
  const rent = issue.monthlyRentUsd;
  const from = issue.noticeSentAt;
  const closed = isClosed(issue);
  // Same stop as the tenant's meter: paused at a fix waiting for the resident.
  const pausedAt = issue.status === "fixed_pending" ? clockStop(issue) : undefined;

  useEffect(() => {
    if (!rent || !from) return;
    let alive = true;
    const to = pausedAt ? `&to=${encodeURIComponent(pausedAt)}` : "";
    const load = () =>
      api<AbatementEstimate>(`/api/abatement?category=${issue.category}&rent=${rent}&from=${encodeURIComponent(from)}${to}`).then(
        (e) => alive && (setEst(e), setFailed(false)),
        () => alive && setFailed(true),
      );
    load();
    const timer = pausedAt ? undefined : setInterval(load, 10 * 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [issue.category, rent, from, pausedAt]);

  if (closed) return null;
  return (
    <Card title={t("ll.exposure.title")}>
      {!rent || !from ? (
        <p className="text-ink-2">{t(rent ? "ll.exposure.notSent" : "ll.exposure.noRent")}</p>
      ) : est ? (
        <ExposureBody est={est} rent={rent} paused={Boolean(pausedAt)} />
      ) : failed ? (
        <p className="text-ink-2">{t("ll.exposure.label")}</p>
      ) : (
        <SkeletonLines lines={2} label={t("ll.exposure.title")} />
      )}
    </Card>
  );
}

/*
  Mirrors the tenant's MeterBody: day 0 shows the daily rate, then the running
  range counts up with the daily rate under it. The tenant's "Keep paying rent."
  is advice to the resident, so the landlord's label leaves it out.
*/
function ExposureBody({ est, rent, paused }: { est: AbatementEstimate; rent: number; paused: boolean }) {
  const { lang, t } = useLandlordT();
  const low = useCountUp(est.lowUsd);
  const high = useCountUp(est.highUsd);
  const dayLow = formatUsd(perDayUsd(rent, est.lowPct), lang);
  const dayHigh = formatUsd(perDayUsd(rent, est.highPct), lang);
  const days = pluralForm(lang, est.days) === "one" ? "day" : "days";
  return (
    <div className="space-y-2">
      {est.days < 1 ? (
        <Figure size="md" mark={false} value={`${dayLow} - ${dayHigh}`} unit={t("issue.meter.perDay")} caption={t(paused ? "ll.exposure.paused" : "issue.meter.startsTomorrow")} />
      ) : (
        <>
          <Figure
            size="md"
            mark={false}
            value={`${formatUsd(low, lang)} - ${formatUsd(high, lang)}`}
            caption={t(`ll.exposure.${days}${paused ? "ToFix" : ""}`, { n: formatNumber(est.days, lang) })}
          />
          {paused ? (
            <p className="font-semibold">{t("ll.exposure.paused")}</p>
          ) : (
            <p className="tabular font-semibold text-alert">
              {t("issue.meter.eachDay", { range: `${dayLow} - ${dayHigh}` })}
            </p>
          )}
        </>
      )}
      <p className="text-sm text-ink-2">{t("ll.exposure.label")}</p>
    </div>
  );
}

/** The before photo and the problems found on it (the letter's content). */
function Reported({ issue }: { issue: PublicIssue }) {
  const { lang, t } = useLandlordT();
  const sameLang = lang === issue.lang;
  return (
    <Card as="section" aria-labelledby="reported" className="space-y-4">
      <h2 id="reported" className="text-xl font-bold">
        {t("ll.reported")}
      </h2>
      {issue.beforePhotoUrl && (
        <figure className="relative">
          <img
            src={issue.beforePhotoUrl}
            alt={t("issue.before")}
            className="aspect-[4/3] max-h-[360px] w-full rounded-[var(--radius-control)] border border-rule bg-paper object-cover"
          />
          <figcaption className="absolute top-2 left-2 rounded-md bg-ink/85 px-2 py-0.5 text-sm font-semibold text-white">{t("issue.before")}</figcaption>
        </figure>
      )}
      {issue.detected.length > 0 && (
        <ul className="space-y-3">
          {issue.detected.map((d, i) => {
            const label = sameLang ? d.label : (d.label_en ?? d.label);
            const evidence = sameLang ? d.evidence : (d.evidence_en ?? d.evidence);
            return (
              <li key={`${d.category}-${i}`} className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-semibold">{label}</p>
                  <span className={cx("rounded-md px-2 py-0.5 text-sm font-medium", SEVERITY_CLASS[d.severity])}>{t(`sev.${d.severity}`)}</span>
                </div>
                {evidence && <p className="text-ink-2">{evidence}</p>}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function Attempts({ issue }: { issue: PublicIssue }) {
  const { t } = useLandlordT();
  return (
    <section aria-labelledby="attempts" className="space-y-3">
      <h2 id="attempts" className="text-xl font-bold">
        {t("ll.attempts")}
      </h2>
      {issue.attempts.length === 0 ? (
        <p className="text-ink-2">{t("ll.attempts.none")}</p>
      ) : (
        <ol className="space-y-3">
          {[...issue.attempts].reverse().map((a) => (
            <li key={a.n}>
              <AttemptCard attempt={a} beforeUrl={issue.beforePhotoUrl} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** One pre-check row: the check in the reader's language, then the model's sentence or a fixed hint. */
function CheckLine({ row: r }: { row: CheckRow }) {
  const { t } = useLandlordT();
  const Mark = r.ok ? CircleCheck : CircleX;
  const detail = r.detail ?? (r.detailKey ? t(r.detailKey) : "");
  return (
    <li className="flex items-start gap-2">
      <Mark aria-hidden className={cx("mt-0.5 size-5 shrink-0", r.ok ? "text-ok" : "text-alert")} />
      <span className="min-w-0">
        <span className="sr-only">{r.ok ? t("ll.reason.ok") : t("ll.reason.fail")}: </span>
        <span className="font-semibold">{t(r.label)}</span>
        {detail && <span className={cx("block", r.ok ? "text-ink-2" : "text-ink")}>{detail}</span>}
      </span>
    </li>
  );
}

/**
 * One attempt, same reading as the tenant's: the card's color is the photo check
 * alone, and the resident's answer is its own row under it.
 */
function AttemptCard({ attempt: a, beforeUrl }: { attempt: Attempt; beforeUrl: string }) {
  const { lang, t } = useLandlordT();
  const check = a.precheck ? precheckRows(a.precheck, lang) : null;
  const tone = a.precheck ? (a.precheck.pass ? "ok" : "alert") : "plain";
  return (
    <Card as="article" tone={tone} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold">
          {t("issue.attempt")} {a.n}
        </h3>
        <span className="tabular text-sm text-ink-2">{formatWhen(a.startedAt, lang)}</span>
      </div>
      {a.afterPhotoUrl || a.precheck ? (
        <PhotoPair before={beforeUrl || undefined} after={a.afterPhotoUrl} pass={a.precheck?.pass} />
      ) : (
        <p className="text-ink-2">{t("ll.attempt.waiting")}</p>
      )}
      {a.precheck && check && (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{a.precheck.pass ? t("ll.attempt.passed") : t("ll.attempt.failed")}</p>
            {check.estimated && <Badge kind="estimated" />}
          </div>
          <ul className="mt-2 space-y-2">
            {check.rows.map((r) => (
              <CheckLine key={r.check} row={r} />
            ))}
          </ul>
        </div>
      )}
      {a.outcome === "still_leaking" && (
        <p className="flex items-start gap-2 rounded-[var(--radius-control)] border border-alert/40 bg-alert-tint px-3 py-2.5 font-semibold text-alert">
          <Siren aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t("ll.attempt.disputed")}
        </p>
      )}
      {a.outcome === "confirmed" && <p className="font-semibold text-ok">{t("ll.attempt.confirmed")}</p>}
      {a.outcome === "not_disputed" && <p className="font-semibold">{t("ll.attempt.notDisputed")}</p>}
    </Card>
  );
}

const ACTOR_ICON: Record<Party | "system", typeof User> = { tenant: User, landlord: Building, pro: HardHat, system: Bot };

function Activity({ issue }: { issue: PublicIssue }) {
  const { lang, t } = useLandlordT();
  const events = [...issue.events].reverse();
  return (
    <section aria-labelledby="activity" className="space-y-3">
      <h2 id="activity" className="text-xl font-bold">
        {t("ll.log")}
      </h2>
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
  );
}
