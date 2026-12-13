import { useEffect, useState, type ChangeEvent } from "react";
import { useParams, useSearchParams } from "react-router";
import {
  Bot,
  Building,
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
  User,
} from "lucide-react";
import type { AbatementEstimate, Attempt, HpdClass, IssueResponse, Party, PrecheckResult, ProLinkResponse, PublicIssue } from "@shared/contract";
import { Badge, Button, CATEGORY_ICON, Card, Figure, SEVERITY_CLASS, Skeleton, SkeletonLines, StatusPill, cx } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { resizeImage } from "../../lib/resizeImage.ts";
import { useIssue } from "../../lib/useIssue.ts";
import { elapsed, formatUsd, formatWhen, useNow } from "../issue/time.ts";
import { VerifiedBadge } from "../issue/VerifiedBadge.tsx";
import { ProofLink } from "../issue/ProofLink.tsx";
import { BookPro } from "./BookPro.tsx";
import { LANDLORD_PANELS } from "./slots.ts";
import { useLandlordT } from "./strings.ts";

const HOUR = 3600_000;
/** The reason the server adds when the AI pre-check fell back to the mock (lib/ai/precheck.ts). */
const AI_UNAVAILABLE = "AI check unavailable, estimated";
const DISPUTE_WINDOW_MS = 72 * HOUR;
/** Our response targets by HPD class (ours, never a legal deadline). Same as the tenant screen. */
const TARGET_DAYS: Record<HpdClass, number> = { C: 1, B: 7, A: 30 };

type Act = (action: string, body?: unknown) => Promise<unknown>;

/** Reasons without the "estimated" marker (shown as a badge instead). */
const reasonsOf = (p: PrecheckResult) => p.reasons.filter((r) => r !== AI_UNAVAILABLE);
/** The server lists what failed first, then what passed. */
const failCount = (p: PrecheckResult) => [!p.sameSpot, !p.problemGone, p.reused, !p.fresh].filter(Boolean).length;

const isClosed = (issue: PublicIssue) => issue.status === "confirmed" || issue.status === "not_disputed";

/** /l/:id?t=<landlordToken>: the landlord claims and fixes the repair. No account. */
export function LandlordScreen() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const { issue, role, error, act, refetch } = useIssue(id, token || undefined);
  const { t } = useLandlordT();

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

function LandlordView({ issue, token, act, refetch }: ViewProps) {
  const { t } = useLandlordT();
  const Icon = CATEGORY_ICON[issue.category];
  const closed = isClosed(issue);
  const working = !!issue.claimedAt && !closed;
  const { stopgap: Stopgap, register: Register } = LANDLORD_PANELS;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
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
        <h1 className="text-3xl font-extrabold break-words sm:text-4xl">
          {issue.address}, {t("issue.apt")} {issue.unit}
        </h1>
        <p className="text-lg text-ink-2">{t("ll.lede")}</p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:items-start">
        {/* Rail first in the DOM so phones see the clock and the next step first. */}
        <aside className="space-y-4 lg:col-start-2 lg:row-start-1">
          <ClockPanel issue={issue} />
          <NextStep issue={issue} token={token} act={act} refetch={refetch} />
          <Exposure issue={issue} />
          {working && <BookPro issue={issue} act={act} />}
          {working && Stopgap && <Stopgap issue={issue} token={token} act={act} />}
          {Register && <Register issue={issue} token={token} act={act} />}
          <ProofLink issueId={issue.id} />
        </aside>

        <section aria-labelledby="record" className="space-y-6 lg:col-start-1 lg:row-start-1">
          <h2 id="record" className="sr-only">
            {t("issue.record")}
          </h2>
          <Reported issue={issue} />
          <Attempts issue={issue} />
          <Activity issue={issue} />
        </section>
      </div>
    </div>
  );
}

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
  // A closed record stops the clock at the fix that closed it.
  const fixedAt = closed ? issue.attempts.at(-1)?.fixedAt : undefined;
  // T10's class detail is English only; other languages keep the short badge.
  const citedDetail = lang === "en" ? clock?.ifCitedText : undefined;

  return (
    <Card tone="record" className="space-y-4">
      {issue.noticeSentAt ? (
        <Figure
          value={elapsed(issue.noticeSentAt, fixedAt ? Date.parse(fixedAt) : now)}
          caption={fixedAt ? t("ll.clock.fixedIn") : `${t("ll.clock.since")} ${formatWhen(issue.noticeSentAt, lang)}`}
        />
      ) : (
        <p className="text-lg text-ink-2">{t("ll.clock.notSent")}</p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <StatusPill status={issue.status} />
        <Badge>
          {t("issue.attempt")} {attempt}
        </Badge>
        <Badge kind="info">{`${t("issue.class")} ${hpdClass} ${t("issue.ifCited")}`}</Badge>
      </div>
      {citedDetail && <p className="text-sm text-ink-2">{citedDetail}</p>}
      {showDue && (
        <div className={cx("flex items-start gap-3 rounded-[var(--radius-control)] p-3", overdue ? "bg-alert-tint text-alert" : "bg-paper")}>
          <CalendarClock aria-hidden className="mt-0.5 size-5 shrink-0" />
          <div>
            <p className="font-semibold">
              {overdue ? t("ll.overdue") : t("ll.dueBy")} <span className="tabular">{formatWhen(new Date(due!).toISOString(), lang)}</span>
            </p>
            <p className={cx("text-sm", overdue ? "text-alert" : "text-ink-2")}>
              {t("ll.targetLine", { days: t(`ll.target.${hpdClass}`) })}
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}

function NextStep({ issue, token, act, refetch }: ViewProps) {
  const { lang, t } = useLandlordT();
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");
  const current = issue.attempts.at(-1);
  const previous = issue.attempts.at(-2);
  const rejected = current?.precheck && !current.precheck.pass ? current.precheck : null;

  const claim = async () => {
    setBusy("claim");
    setErr("");
    try {
      await act("claim");
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy("");
    }
  };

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

  const canUpload = !!current && !current.fixedAt && !current.outcome && !isClosed(issue);
  const fixedBy = issue.status === "fixed_pending" && current?.fixedAt ? new Date(Date.parse(current.fixedAt) + DISPUTE_WINDOW_MS).toISOString() : null;
  const tone = issue.status === "fixed_pending" ? "wait" : isClosed(issue) ? "ok" : "plain";

  return (
    <Card tone={tone} title={t("ll.next")}>
      {issue.status === "open" && !issue.claimedAt && (
        <div className="space-y-4">
          <p>{t("ll.open.body")}</p>
          <Button size="lg" block icon={<Handshake aria-hidden className="size-5" />} loading={busy === "claim"} onClick={claim}>
            {t("ll.claim")}
          </Button>
        </div>
      )}

      {canUpload && (
        <div className="space-y-4">
          {previous?.outcome === "still_leaking" && !current.afterPhotoUrl && (
            <p className="rounded-[var(--radius-control)] bg-alert-tint p-3 font-semibold text-alert">
              {t("ll.retryAttempt", { n: previous.n, m: current.n })}
            </p>
          )}
          {issue.status === "escalated" && <p>{t("ll.escalated.body")}</p>}
          {rejected ? (
            <div className="rounded-[var(--radius-control)] bg-alert-tint p-3 text-alert" role="status">
              <p className="flex items-center gap-2 font-semibold">
                <CircleX aria-hidden className="size-5 shrink-0" /> {t("ll.rejected")}
              </p>
              <ul className="mt-1 list-disc pl-7">
                {reasonsOf(rejected).slice(0, failCount(rejected)).map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
              <p className="mt-2 text-ink">{t("ll.rejected.body")}</p>
            </div>
          ) : (
            issue.status !== "escalated" && <p>{t("ll.claimed.body")}</p>
          )}
          <PhotoButton busy={busy === "photo"} again={!!rejected} onChange={onPhoto} />
          <p className="text-sm text-ink-2">{t("ll.upload.hint")}</p>
          <div className="flex items-center gap-3 text-sm text-ink-2" aria-hidden>
            <span className="h-px flex-1 bg-rule" />
            {t("ll.or")}
            <span className="h-px flex-1 bg-rule" />
          </div>
          <ProLink issueId={issue.id} token={token} />
        </div>
      )}

      {fixedBy && <p>{t("ll.fixed.body", { when: formatWhen(fixedBy, lang) })}</p>}
      {issue.status === "confirmed" && (
        <>
          <p className="flex items-start gap-2">
            <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-ok" /> {t("ll.confirmed.body")}
          </p>
          <VerifiedBadge resident={issue.verifiedResident} className="mt-3" />
        </>
      )}
      {issue.status === "not_disputed" && <p>{t("ll.not_disputed.body")}</p>}
      {err && (
        <p role="alert" className="mt-3 text-alert">
          {err}
        </p>
      )}
    </Card>
  );
}

function PhotoButton({ busy, again, onChange }: { busy: boolean; again: boolean; onChange: (e: ChangeEvent<HTMLInputElement>) => void }) {
  const { t } = useLandlordT();
  return (
    <label
      className={cx(
        "inline-flex min-h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-control)] bg-ink px-6 text-lg font-semibold text-white",
        "transition-colors duration-150 hover:bg-[#22325a] focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-info",
        busy && "pointer-events-none opacity-55",
      )}
    >
      {busy ? <Spinner /> : <Camera aria-hidden className="size-5" />}
      <span>{busy ? t("ll.uploading") : again ? t("ll.uploadAgain") : t("ll.upload")}</span>
      <input type="file" accept="image/*" capture="environment" className="sr-only" disabled={busy} onChange={onChange} />
      <span aria-live="polite" className="sr-only">
        {busy ? t("ll.uploading") : ""}
      </span>
    </label>
  );
}

function Spinner() {
  return <span aria-hidden className="size-5 animate-spin rounded-full border-2 border-white/40 border-t-white" />;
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

/** F4 landlord side: the tenant's abatement estimate, framed as exposure. */
function Exposure({ issue }: { issue: PublicIssue }) {
  const { lang, t } = useLandlordT();
  const [est, setEst] = useState<AbatementEstimate | null>(null);
  const [failed, setFailed] = useState(false);
  const rent = issue.monthlyRentUsd;
  const from = issue.noticeSentAt;
  const closed = isClosed(issue);

  useEffect(() => {
    if (!rent || !from) return;
    let alive = true;
    const load = () =>
      api<AbatementEstimate>(`/api/abatement?category=${issue.category}&rent=${rent}&from=${encodeURIComponent(from)}`).then(
        (e) => alive && (setEst(e), setFailed(false)),
        () => alive && setFailed(true),
      );
    load();
    const timer = setInterval(load, 10 * 60_000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, [issue.category, rent, from]);

  if (closed) return null;
  if (!rent || !from) {
    return (
      <Card title={t("ll.exposure.title")}>
        <p className="text-ink-2">{t(rent ? "ll.exposure.notSent" : "ll.exposure.noRent")}</p>
      </Card>
    );
  }

  const daily = (rent * 12) / 365;
  return (
    <Card title={t("ll.exposure.title")}>
      {est ? (
        <div className="space-y-2">
          {est.days > 0 ? (
            <Figure
              size="md"
              mark={false}
              value={`${formatUsd(est.lowUsd, lang)} - ${formatUsd(est.highUsd, lang)}`}
              caption={`${est.days} ${t(est.days === 1 ? "ll.exposure.day" : "ll.exposure.days")}`}
            />
          ) : null}
          <p className={cx(est.days > 0 ? "text-ink-2" : "text-lg font-semibold")}>
            {t("ll.exposure.perDay", {
              low: formatUsd(Math.max(1, Math.round((daily * est.lowPct) / 100)), lang),
              high: formatUsd(Math.max(1, Math.round((daily * est.highPct) / 100)), lang),
            })}
          </p>
          <p className="text-sm text-ink-2">{t("ll.exposure.label")}</p>
        </div>
      ) : failed ? (
        <p className="text-ink-2">{t("ll.exposure.label")}</p>
      ) : (
        <SkeletonLines lines={2} label={t("ll.exposure.title")} />
      )}
    </Card>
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
        <figure className="space-y-1">
          <img
            src={issue.beforePhotoUrl}
            alt={t("issue.before")}
            className="aspect-[4/3] max-h-[360px] w-full rounded-[var(--radius-control)] border border-rule bg-paper object-cover"
          />
          <figcaption className="text-sm text-ink-2">{t("issue.before")}</figcaption>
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

function AttemptCard({ attempt: a, beforeUrl }: { attempt: Attempt; beforeUrl: string }) {
  const { lang, t } = useLandlordT();
  const pass = a.precheck?.pass;
  const estimated = a.precheck?.reasons.includes(AI_UNAVAILABLE);
  const tone = a.outcome === "still_leaking" || pass === false ? "alert" : a.outcome ? "ok" : pass ? "wait" : "plain";
  return (
    <Card as="article" tone={tone} className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-lg font-bold">
          {t("issue.attempt")} {a.n}
        </h3>
        <span className="tabular text-sm text-ink-2">{formatWhen(a.startedAt, lang)}</span>
      </div>
      {a.afterPhotoUrl ? (
        <div className="grid grid-cols-2 gap-2 sm:gap-3">
          <Photo src={beforeUrl} caption={t("issue.before")} />
          <Photo src={a.afterPhotoUrl} caption={t("issue.after")} stamp={pass} />
        </div>
      ) : (
        <p className="text-ink-2">{t("ll.attempt.waiting")}</p>
      )}
      {a.precheck && (
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{pass ? t("ll.attempt.passed") : t("ll.attempt.failed")}</p>
            {estimated && <Badge kind="estimated">{t("ll.estimated")}</Badge>}
          </div>
          <ul className="mt-1 space-y-1">
            {reasonsOf(a.precheck).map((r, i) => {
              const failed = i < failCount(a.precheck!);
              const Mark = failed ? CircleX : CircleCheck;
              return (
                <li key={r} className="flex items-start gap-2">
                  <Mark aria-label={failed ? t("ll.reason.fail") : t("ll.reason.ok")} className={cx("mt-0.5 size-5 shrink-0", failed ? "text-alert" : "text-ok")} />
                  <span>{r}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {a.outcome === "still_leaking" && <p className="font-semibold text-alert">{t("ll.attempt.disputed")}</p>}
      {a.outcome === "confirmed" && <p className="font-semibold text-ok">{t("ll.attempt.confirmed")}</p>}
      {a.outcome === "not_disputed" && <p className="font-semibold">{t("ll.attempt.notDisputed")}</p>}
    </Card>
  );
}

function Photo({ src, caption, stamp }: { src: string; caption: string; stamp?: boolean }) {
  return (
    <figure className="space-y-1">
      <div className="relative">
        <img src={src} alt={caption} className="aspect-[4/3] w-full rounded-[var(--radius-control)] border border-rule bg-paper object-cover" />
        {stamp !== undefined && (
          <span
            className={cx(
              "absolute top-2 right-2 grid size-9 place-items-center rounded-full border-2 border-white",
              stamp ? "bg-ok text-white" : "bg-alert text-white",
            )}
          >
            {stamp ? <Check aria-hidden className="size-5" /> : <CircleX aria-hidden className="size-5" />}
          </span>
        )}
      </div>
      <figcaption className="text-sm text-ink-2">{caption}</figcaption>
    </figure>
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
              <p>{e.text}</p>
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
