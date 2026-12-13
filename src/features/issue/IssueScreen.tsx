import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { Check, Copy, Landmark, LockKeyhole, Radio, Siren, ThumbsUp } from "lucide-react";
import type { PublicIssue } from "@shared/contract";
import { AddPhotoCard, LandlordLinkCard } from "./AgentFiled.tsx";
import { Badge, Button, CATEGORY_ICON, Card, Sheet, Skeleton, SkeletonLines } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { useIssue } from "../../lib/useIssue.ts";
import { ClockCard } from "./ClockCard.tsx";
import { MeterCard } from "./MeterCard.tsx";
import { Progress } from "./Progress.tsx";
import { ProofLink } from "./ProofLink.tsx";
import { Timeline } from "./Timeline.tsx";
import { VerifiedBadge } from "./VerifiedBadge.tsx";
import { formatWhen } from "./time.ts";

const WINDOW_MS = 72 * 3600_000;

export function IssueScreen() {
  const { id = "" } = useParams();
  return <LiveIssue id={id} />;
}

function LiveIssue({ id }: { id: string }) {
  const { issue, error, act } = useIssue(id);
  // The tenant link opens in the record's language until the visitor picks one.
  const { suggestLang } = useLang();
  const recordLang = issue?.lang;
  useEffect(() => {
    if (recordLang) suggestLang(recordLang);
  }, [recordLang, suggestLang]);
  return <IssueView issue={issue} error={error} act={act} />;
}

type Props = { issue: PublicIssue | null; error: string | null; act: (action: string, body?: unknown) => Promise<unknown> };

function IssueView({ issue, error, act }: Props) {
  const { lang, t } = useLang();
  const [sheet, setSheet] = useState(false);
  const [busy, setBusy] = useState("");
  const [actError, setActError] = useState("");
  const [handedLink, setHandedLink] = useState<string | null>(null);

  if (error && !issue) {
    return (
      <Card tone="alert" title={t("issue.notFound")}>
        <Link to="/" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">LemonAid</Link>
      </Card>
    );
  }
  if (!issue) {
    return (
      <div className="grid gap-6 lg:grid-cols-[1fr_400px]" aria-busy>
        <div className="space-y-4">
          <Skeleton className="h-10 w-2/3" label={t("issue.loading")} />
          <SkeletonLines lines={4} label={t("issue.loading")} />
        </div>
        <Skeleton className="h-56 w-full" />
      </div>
    );
  }

  const run = async (action: string) => {
    setBusy(action);
    setActError("");
    try {
      await act(action);
    } catch (e) {
      setActError(e instanceof Error ? e.message : "That did not go through.");
    } finally {
      setBusy("");
      setSheet(false);
    }
  };

  const Icon = CATEGORY_ICON[issue.category];
  const current = issue.attempts[issue.attempts.length - 1];
  const disputeBy = issue.status === "fixed_pending" && current?.fixedAt ? new Date(Date.parse(current.fixedAt) + WINDOW_MS).toISOString() : null;
  const closed = issue.status === "confirmed" || issue.status === "not_disputed";
  const landlordUrl = handedLink ?? sessionStorage.getItem(`landlordUrl:${issue.id}`);
  const pay = issue.payOnProof?.state === "held" ? "pop.tenant.held" : issue.payOnProof?.state === "released" ? "pop.tenant.released" : null;
  const stillKey = issue.category === "mold_leak" || issue.category === "plumbing" ? "issue.still" : "issue.stillGeneric";
  const rejected = issue.status === "claimed" && current?.precheck && !current.precheck.pass;
  const nextKey = issue.status === "fixed_pending" ? "fixed" : rejected ? "rejected" : issue.status;
  // Escalated records (and closed ones that went to 311 first) link back to the prepared review.
  const show311 = issue.status === "escalated" || (closed && !!issue.escalation);

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2 text-ink-2">
          <Icon aria-hidden className="size-5" />
          <span>{t(`cat.${issue.category}`)}</span>
          {issue.demo && <Badge kind="demo" />}
          <span className="inline-flex items-center gap-1 text-sm">
            <Radio aria-hidden className="size-4 text-ok" /> {t("issue.live")}
          </span>
        </div>
        <h1 className="text-3xl font-extrabold sm:text-4xl">
          {issue.address}, {t("issue.apt")} {issue.unit}
        </h1>
        <div className="max-w-2xl pt-4">
          <Progress issue={issue} />
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_400px] lg:items-start">
        {/* Rail first in the DOM so phones see the clock and the action first. */}
        <aside className="space-y-4 lg:sticky lg:top-6 lg:col-start-2 lg:row-start-1">
          <ClockCard issue={issue} />

          <Card tone={issue.status === "fixed_pending" ? "wait" : closed ? "ok" : "plain"} title={t("issue.next")}>
            <p>{t(`issue.next.${nextKey}`)}</p>
            {disputeBy && (
              <p className="mt-2 font-semibold">
                {t("issue.disputeBy").replace("{when}", formatWhen(disputeBy, lang))}
              </p>
            )}
            {disputeBy && issue.category === "heat_hot_water" && <p className="mt-2 text-sm text-ink-2">{t("issue.heatNight")}</p>}
            <VerifiedBadge resident={issue.verifiedResident} className="mt-3" />
            {pay && (
              <p className="mt-3 flex items-start gap-2 text-sm text-ink-2">
                <LockKeyhole aria-hidden className="mt-0.5 size-4 shrink-0" />
                <span>{t(pay)}</span>
              </p>
            )}
            {issue.status === "fixed_pending" && (
              <div className="mt-4 grid gap-3">
                <Button size="lg" block icon={<ThumbsUp aria-hidden className="size-5" />} loading={busy === "confirm"} onClick={() => run("confirm")}>
                  {t("issue.confirm")}
                </Button>
                <Button size="lg" block variant="danger" icon={<Siren aria-hidden className="size-5" />} onClick={() => setSheet(true)}>
                  {t(stillKey)}
                </Button>
              </div>
            )}
            {!closed && issue.status !== "escalated" && issue.status !== "fixed_pending" && (
              <div className="mt-4 space-y-2">
                <Link
                  to={`/escalate/${issue.id}`}
                  className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-[var(--radius-button)] border-2 border-ink bg-sheet px-6 text-lg font-semibold hover:bg-paper"
                >
                  <Landmark aria-hidden className="size-5" /> {t("issue.file311")}
                </Link>
                <p className="text-sm text-ink-2">{t("issue.file311.hint")}</p>
              </div>
            )}
            {show311 && (
              <Link
                to={`/escalate/${issue.id}`}
                className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-button)] border-2 border-ink bg-sheet px-5 font-semibold hover:bg-paper"
              >
                <Landmark aria-hidden className="size-5" /> {t("issue.open311")}
              </Link>
            )}
            {actError && <p role="alert" className="mt-3 text-alert">{actError}</p>}
          </Card>

          {/* An agent-filed record: the landlord has no link until the resident sends it, so this comes first. */}
          {!landlordUrl && issue.landlordLinkPending && !closed && <LandlordLinkCard issueId={issue.id} onLink={setHandedLink} />}
          <MeterCard issue={issue} />
          <ProofLink issueId={issue.id} />

          {landlordUrl && !closed && <ShareCard url={landlordUrl} />}
        </aside>

        <section aria-labelledby="record" className="space-y-4 lg:col-start-1 lg:row-start-1">
          <h2 id="record" className="text-2xl font-bold">{t("issue.record")}</h2>
          {!issue.beforePhotoUrl && !closed && <AddPhotoCard issueId={issue.id} />}
          {issue.beforePhotoUrl && issue.attempts.every((a) => !a.afterPhotoUrl && !a.precheck) && (
            <figure className="relative max-w-md">
              <img src={issue.beforePhotoUrl} alt={t("issue.before")} className="aspect-[4/3] w-full rounded-[var(--radius-surface)] border border-rule object-cover" />
              <figcaption className="absolute top-2 left-2 rounded-md bg-ink/85 px-2 py-0.5 text-sm font-semibold text-white">{t("issue.before")}</figcaption>
            </figure>
          )}
          <Timeline issue={issue} />
        </section>
      </div>

      <Sheet
        open={sheet}
        onClose={() => setSheet(false)}
        title={t("issue.still.title")}
        footer={
          <Button block size="lg" variant="danger" loading={busy === "still-leaking"} onClick={() => run("still-leaking")}>
            {t("issue.still.yes")}
          </Button>
        }
      >
        <p>{t("issue.still.body")}</p>
      </Sheet>
    </div>
  );
}

function ShareCard({ url }: { url: string }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const full = new URL(url, location.origin).toString();
  return (
    <Card title={t("issue.share.title")}>
      <p className="text-ink-2">{t("issue.share.body")}</p>
      <p className="mt-2 rounded-md border border-rule bg-paper px-3 py-2 text-sm break-all">{full}</p>
      <Button
        className="mt-3"
        variant="secondary"
        icon={copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />}
        onClick={() => navigator.clipboard?.writeText(full).then(() => setCopied(true))}
      >
        {copied ? t("issue.share.copied") : t("issue.share.copy")}
      </Button>
    </Card>
  );
}
