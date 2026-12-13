import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeft, Check, ExternalLink, Hand, Landmark, Radio, RotateCcw, ShieldCheck, UserRound } from "lucide-react";
import { CATEGORIES, CATEGORY_LABELS, type PublicIssue } from "@shared/contract";
import { useLang } from "../../lib/i18n.tsx";
import { Badge, Button, Card, Figure, Skeleton, SkeletonLines, cx } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { useIssue } from "../../lib/useIssue.ts";
import { TOTAL_STEPS, cityPage, latestRun, phaseOf, type Phase } from "./runState.ts";
import { StepLog } from "./StepLog.tsx";
import { useEscalateT } from "./strings.ts";

// Shapes of netlify/server/routes/escalate.ts (T11 server, PR #26).
type StartResponse = { runId: string; liveViewUrl: string };
type Status = {
  mode: "replay" | "live";
  session?: { runId: string; stoppedAt?: "review"; liveViewUrl?: string; mode: "replay" | "live"; interrupted: boolean };
};

/**
 * /escalate/:id (F5). Consent first; then String's run log and live view; then
 * the hand-off: the practice run never submits; the tenant files the real complaint on NYC311.
 */
export function EscalateScreen() {
  const { id = "" } = useParams();
  const t = useEscalateT();
  const { issue, error } = useIssue(id);

  if (error && !issue) {
    return (
      <Card tone="alert" title={t("notFound")}>
        <Link to="/" className="inline-flex min-h-11 items-center font-semibold underline underline-offset-4">
          LemonAid
        </Link>
      </Card>
    );
  }
  if (!issue) {
    return (
      <div className="space-y-4" aria-busy>
        <Skeleton className="h-10 w-2/3" label={t("run.loading")} />
        <SkeletonLines lines={4} label={t("run.loading")} />
      </div>
    );
  }
  return <Escalate issue={issue} />;
}

/** GET /api/issues/:id/escalate: mode, the live view link and whether a run was cut off. */
function useStatus(issue: PublicIssue) {
  const [status, setStatus] = useState<Status | null>(null);
  const refresh = useCallback(() => {
    api<Status>(`/api/issues/${issue.id}/escalate`)
      .then(setStatus)
      .catch(() => {});
  }, [issue.id]);
  const runId = issue.escalation?.runId;
  const stopped = issue.escalation?.stoppedAt;
  const lastKind = issue.events.at(-1)?.kind;
  useEffect(refresh, [refresh, runId, stopped, lastKind]);
  useEffect(() => {
    const timer = setInterval(refresh, 2000);
    return () => clearInterval(timer);
  }, [refresh]);
  return { status, refresh };
}

function Escalate({ issue }: { issue: PublicIssue }) {
  const t = useEscalateT();
  const { lang, t: tr } = useLang();
  const es = lang === "es";
  const [address, setAddress] = useState(issue.address);
  const [unit, setUnit] = useState(issue.unit);
  const [category, setCategory] = useState(issue.category);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [startError, setStartError] = useState("");
  const [started, setStarted] = useState<StartResponse | null>(null);
  const { status, refresh } = useStatus(issue);
  const rows = latestRun(issue);
  const session = status?.session?.runId === issue.escalation?.runId ? status?.session : undefined;
  const phase = phaseOf(issue, rows, Boolean(session?.interrupted));
  const mode = session?.mode ?? (issue.escalation?.runId.startsWith("live-") ? "live" : status?.mode ?? "replay");
  const closed = issue.status === "confirmed" || issue.status === "not_disputed";
  const liveViewUrl = session?.liveViewUrl ?? (started?.runId === issue.escalation?.runId ? started?.liveViewUrl : undefined);

  const start = async (replay = false) => {
    if (!address.trim()) {
      setStartError(es ? "Escribe una dirección." : "Enter a building address.");
      return;
    }

    setBusy(true);
    setStartError("");
    try {
      setStarted(
        await api<StartResponse>(`/api/issues/${issue.id}/escalate`, { method: "POST", json: {
          consent: true,
          details: { address, unit, category },
          ...(replay ? { replay: true } : {}),
        } }),
      );
      refresh();
    } catch (e) {
      setStartError(e instanceof Error ? e.message : "That did not go through. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <Link
          to={`/issue/${issue.id}`}
          className="-ml-1 inline-flex min-h-11 items-center gap-2 rounded-md px-1 font-semibold underline-offset-4 hover:underline"
        >
          <ArrowLeft aria-hidden className="size-5" /> {t("back")}
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-ink-2">
          <Landmark aria-hidden className="size-5" />
          <span>{t("title")}</span>
          {phase !== "consent" &&
            (mode === "live" ? (
              <span className="inline-flex items-center gap-1 text-sm">
                <Radio aria-hidden className="size-4 text-ok" /> {t("run.live")}
              </span>
            ) : (
              <Badge kind="demo" className="max-w-full">{t("run.replay")}</Badge>
            ))}
        </div>
        <h1 className="text-3xl font-extrabold sm:text-4xl">
          {issue.address}, {t("apt")} {issue.unit}
        </h1>
      </header>

      <Card title={es ? "Datos de la queja" : "Confirm complaint details"}>
        <p className="mb-4 text-sm text-ink-2">
          {es ? "Corrige los datos antes de iniciar." : "Correct these details before starting."}
        </p>

        <div className="grid gap-3">
          <label className="grid gap-1 font-semibold">
            {es ? "Dirección" : "Building address"}
            <input
              value={address}
              maxLength={200}
              disabled={busy || (phase !== "consent" && phase !== "failed")}
              onChange={e => setAddress(e.target.value)}
              className="min-h-12 rounded-md border border-rule bg-sheet px-3"
            />
          </label>

          <label className="grid gap-1 font-semibold">
            {es ? "Apartamento" : "Apartment"}
            <input
              value={unit}
              maxLength={40}
              disabled={busy || (phase !== "consent" && phase !== "failed")}
              onChange={e => setUnit(e.target.value)}
              className="min-h-12 rounded-md border border-rule bg-sheet px-3"
            />
          </label>

          <label className="grid gap-1 font-semibold">
            {es ? "Problema" : "Problem"}
            <select
              value={category}
              disabled={busy || (phase !== "consent" && phase !== "failed")}
              onChange={e => setCategory(e.target.value as PublicIssue["category"])}
              className="min-h-12 rounded-md border border-rule bg-sheet px-3"
            >
              {CATEGORIES.map(c => (
                <option key={c} value={c}>{tr(`cat.${c}`)}</option>
              ))}
            </select>
          </label>
        </div>
      </Card>

      {closed && phase === "consent" ? (
        <Card tone="ok">
          <p>{t("closed")}</p>
        </Card>
      ) : phase === "consent" ? (
        <Consent onStart={() => start()} onReplay={() => start(true)} busy={busy} error={startError} offerReplay={status?.mode === "live"} />
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
          <div className="min-w-0 space-y-4">
            <Progress phase={phase} done={rows.filter((r) => r.key && r.key !== "started" && r.key !== "failed").length} />
            {(phase === "yourTurn" || phase === "review") && <HandOff issue={{ ...issue, category }} phase={phase} mode={mode} liveViewUrl={liveViewUrl} />}
            {phase === "failed" && (
              <Card tone="alert" title={t("failed.title")}>
                <p>{t("failed.body")}</p>
                <div className="mt-4 flex flex-wrap gap-3">
                  <Button icon={<RotateCcw aria-hidden className="size-5" />} loading={busy} onClick={() => start()}>
                    {t("failed.again")}
                  </Button>
                  {mode === "live" && (
                    <Button variant="secondary" disabled={busy} onClick={() => start(true)}>
                      {t("failed.replay")}
                    </Button>
                  )}
                </div>
                {startError && (
                  <p role="alert" className="mt-3 text-alert">
                    {startError}
                  </p>
                )}
              </Card>
            )}
            <StepLog rows={rows} pending={phase === "running" ? "string" : phase === "yourTurn" ? "you" : null} />
          </div>
          <div className="min-w-0 lg:sticky lg:top-6">
            <Card title={es ? "Sesión de práctica" : "String practice session"}>
              <p>{t("run.practice")}</p>
              {mode === "live" && liveViewUrl &&
                phase !== "review" && phase !== "failed" && (
                  <a
                    href={liveViewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex min-h-11 items-center gap-2 font-semibold underline"
                  >
                    {es ? "Abrir práctica en otra pestaña" : "Open practice in a separate tab"}
                    <ExternalLink aria-hidden className="size-4" />
                  </a>
                )}
              <p className="mt-3 text-sm text-ink-2">
                {es
                  ? "Usa datos de ejemplo durante la práctica."
                  : "Use sample contact details during the rehearsal."}
              </p>
            </Card>
          </div>
        </div>
      )}

      <section aria-labelledby="direct-title" className="max-w-3xl space-y-3 border-t border-rule pt-6">
        <h2 id="direct-title" className="text-lg font-bold">
          {es ? "¿Prefieres presentarla directamente?" : "Rather file it directly?"}
        </h2>
        <p className="text-ink-2">
          {es
            ? "Copia los datos y presenta la queja tú mismo en el sitio oficial NYC311."
            : "Copy the details and file the complaint yourself on the official NYC311 site."}
        </p>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  `Address: ${address}\nApartment: ${unit}\nProblem: ${CATEGORY_LABELS[category]}`
                );
                setCopied(true);
              } catch {
                setStartError(es ? "No se pudo copiar." : "Clipboard unavailable.");
              }
            }}
          >
            {copied ? (es ? "Copiado" : "Copied") : (es ? "Copiar datos" : "Copy complaint details")}
          </Button>

          <a
            href={cityPage(category)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-2 font-semibold underline"
          >
            {es ? "Abrir NYC311 oficial" : "Open official NYC311"}
            <ExternalLink aria-hidden className="size-4" />
          </a>
        </div>
      </section>
    </div>
  );
}

function Progress({ phase, done }: { phase: Phase; done: number }) {
  const t = useEscalateT();
  const title = phase === "review" ? t("run.titleDone") : phase === "yourTurn" ? t("run.titleTurn") : t("run.title");
  return (
    <div className="space-y-3">
      <h2 className="text-2xl font-bold">{title}</h2>
      <Figure size="md" value={done} unit={`/ ${TOTAL_STEPS}`} caption={t("run.steps")} />
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={TOTAL_STEPS}
        aria-valuenow={done}
        aria-label={t("run.steps")}
        className="h-2 overflow-hidden rounded-full bg-rule/70"
      >
        <span
          className={cx("block h-full rounded-full transition-[width] duration-500", phase === "review" ? "bg-ok" : "bg-ink")}
          style={{ width: `${Math.min(100, (done / TOTAL_STEPS) * 100)}%` }}
        />
      </div>
    </div>
  );
}

function Consent({
  onStart,
  onReplay,
  busy,
  error,
  offerReplay,
}: {
  onStart: () => void;
  onReplay: () => void;
  busy: boolean;
  error: string;
  offerReplay: boolean;
}) {
  const t = useEscalateT();
  const [agreed, setAgreed] = useState(false);
  const [nudge, setNudge] = useState(false);
  return (
    <div className="max-w-3xl space-y-5">
      <p className="text-lg">{t("consent.lede")}</p>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card title={t("consent.fills")}>
          <ul className="space-y-2">
            {(["consent.fills.1", "consent.fills.2", "consent.fills.3", "consent.fills.4"] as const).map((k) => (
              <li key={k} className="flex items-start gap-2">
                <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-ok" />
                {t(k)}
              </li>
            ))}
          </ul>
        </Card>
        <Card title={t("consent.you")}>
          <ul className="space-y-2">
            {(["consent.you.1", "consent.you.2", "consent.you.3"] as const).map((k, i) => (
              <li key={k} className="flex items-start gap-2">
                {i === 2 ? <Hand aria-hidden className="mt-0.5 size-5 shrink-0" /> : <UserRound aria-hidden className="mt-0.5 size-5 shrink-0" />}
                <span className={cx(i === 2 && "font-semibold")}>{t(k)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!agreed) {
            setNudge(true);
            return;
          }
          onStart();
        }}
      >
        <label
          className={cx(
            "flex min-h-14 cursor-pointer items-start gap-3 rounded-[var(--radius-control)] border-2 bg-sheet p-4",
            agreed ? "border-ink" : nudge ? "border-alert" : "border-rule-strong",
          )}
        >
          <input
            type="checkbox"
            checked={agreed}
            onChange={(e) => {
              setAgreed(e.target.checked);
              setNudge(false);
            }}
            aria-describedby={nudge ? "consent-nudge" : undefined}
            className="mt-0.5 size-6 shrink-0 accent-[var(--color-ink)]"
          />
          <span className="font-semibold">{t("consent.check")}</span>
        </label>
        {nudge && (
          <p id="consent-nudge" role="alert" className="text-alert">
            {t("consent.needCheck")}
          </p>
        )}
        <Button type="submit" size="lg" block className="sm:w-auto" loading={busy} icon={<Landmark aria-hidden className="size-5" />}>
          {t("consent.start")}
        </Button>
        <p className="flex items-start gap-2 text-ink-2">
          <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-ok" />
          {t("consent.private")}
        </p>
        {error && (
          <div role="alert" className="space-y-3 text-alert">
            <p>{error}</p>
            {offerReplay && agreed && (
              <Button type="button" variant="secondary" disabled={busy} onClick={onReplay}>
                {t("failed.replay")}
              </Button>
            )}
          </div>
        )}
      </form>
    </div>
  );
}

function HandOff({ issue, phase, mode, liveViewUrl }: { issue: PublicIssue; phase: Phase; mode: "replay" | "live"; liveViewUrl?: string }) {
  const t = useEscalateT();
  const liveHref = mode === "live" && phase === "yourTurn" ? liveViewUrl : undefined;
  return (
    <Card tone="wait" as="section" aria-labelledby="handoff-title">
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sheet text-wait">
          <Hand aria-hidden className="size-5" />
        </span>
        <h2 id="handoff-title" className="pt-1 text-xl font-bold text-ink">
          {t("handoff.title")}
        </h2>
      </div>
      <ol className="mt-4 space-y-2">
        {([mode === "live" ? "handoff.1.live" : "handoff.1", "handoff.2", "handoff.3"] as const).map((k, i) => (
          <li key={k} className="flex items-start gap-3">
            <span className="tabular grid size-7 shrink-0 place-items-center rounded-full bg-sheet text-sm font-bold">{i + 1}</span>
            <span className={cx("pt-0.5", i === 2 && "font-semibold")}>{t(k)}</span>
          </li>
        ))}
      </ol>
      {phase === "review" && (
        <p className="mt-4 flex items-start gap-2 rounded-[var(--radius-control)] bg-sheet p-3 font-semibold text-ok">
          <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0" />
          {t("handoff.review")}
        </p>
      )}
      <div className="mt-4 space-y-1">
        <a
          href={liveHref ?? cityPage(issue.category)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-ink px-6 text-lg font-semibold text-white hover:bg-[#22325a] sm:w-auto"
        >
          {liveHref ? t("handoff.openLive") : t("handoff.openPortal")}
          <ExternalLink aria-hidden className="size-5" />
        </a>
        <p className="text-sm text-ink-2">{t("handoff.newTab")}</p>
      </div>
    </Card>
  );
}
