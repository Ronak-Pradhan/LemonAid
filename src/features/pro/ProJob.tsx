import { useState, type ChangeEvent } from "react";
import { useParams, useSearchParams } from "react-router";
import {
  Camera,
  Check,
  Clock3,
  Crosshair,
  ImageOff,
  LoaderCircle,
  MapPin,
  Sparkles,
  TriangleAlert,
  X,
} from "lucide-react";
import type {
  IssueResponse,
  PrecheckResult,
  PublicIssue,
} from "@shared/contract";
import {
  Badge,
  Card,
  CATEGORY_ICON,
  Skeleton,
  SkeletonLines,
  StatusPill,
  cx,
} from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { useLang } from "../../lib/i18n.tsx";
import { useIssue } from "../../lib/useIssue.ts";
import { PhotoPair } from "../issue/Proof.tsx";
import { precheckRows } from "../issue/precheckRows.ts";
import { resizeImage } from "./resizeImage.ts";
import { PayHold } from "../landlord/PayOnProof.tsx";

/** The pro's job page, opened from the landlord's link: /p/:id?t=<proToken>. Phone first: the pro is standing at the sink. */
export function ProJob() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const token = params.get("t") ?? undefined;
  const { issue, role, error, refetch } = useIssue(id, token);
  const { lang, t } = useLang();
  const [busy, setBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // let the same button take another photo
    if (!file) return;
    // lastModified is when the camera took it; an old gallery photo fails the freshness check.
    const capturedAt = new Date(file.lastModified || Date.now()).toISOString();
    setBusy(true);
    setUploadError(null);
    try {
      const photo = await resizeImage(file, 1600);
      const form = new FormData();
      form.append("image", photo, "after.jpg");
      form.append("capturedAt", capturedAt);
      await api<IssueResponse>(
        `/api/issues/${encodeURIComponent(id)}/after-photo?t=${encodeURIComponent(token ?? "")}`,
        {
          method: "POST",
          body: form,
        },
      );
      await refetch();
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <Problem>{error}</Problem>;
  if (!issue) {
    return (
      <div className="mx-auto max-w-2xl space-y-4" aria-busy>
        <Skeleton className="h-10 w-2/3" label={t("pro.loading")} />
        <Skeleton className="aspect-[4/3] w-full" />
        <SkeletonLines lines={3} label={t("pro.loading")} />
      </div>
    );
  }
  if (role === "tenant") return <Problem>{t("pro.noKey")}</Problem>;

  const attempt = issue.attempts.at(-1);
  const canUpload =
    !!attempt &&
    !attempt.fixedAt &&
    !attempt.outcome &&
    issue.status !== "confirmed" &&
    issue.status !== "not_disputed";
  const Icon = CATEGORY_ICON[issue.category];

  return (
    <article className="mx-auto max-w-2xl space-y-6 lg:max-w-5xl">
      <header className="space-y-3">
        <p className="flex flex-wrap items-center gap-2 font-semibold text-ink-2">
          <span className="rounded-md bg-ink px-2 py-0.5 text-lemon">
            {t("pro.job")}
          </span>
          {attempt && (
            <span>
              {t("issue.attempt")} {attempt.n}
            </span>
          )}
        </p>
        <h1 className="flex items-start gap-3 text-3xl font-extrabold sm:text-4xl">
          <Icon aria-hidden className="mt-1 size-8 shrink-0" />{" "}
          {problemOf(issue, lang, t)}
        </h1>
        <p className="flex items-center gap-2 text-lg text-ink-2">
          <MapPin aria-hidden className="size-5 shrink-0" /> <bdi>{issue.address}</bdi>,{" "}
          {t("issue.apt")} {issue.unit}
        </p>
        <StatusPill status={issue.status} />
      </header>

      {attempt && attempt.n > 1 && !attempt.afterPhotoUrl && (
        <Card tone="alert" as="div">
          <p className="flex items-start gap-2 font-semibold">
            <TriangleAlert
              aria-hidden
              className="mt-0.5 size-5 shrink-0 text-alert"
            />
            {t("pro.retry").replace("{n}", String(attempt.n))}
          </p>
        </Card>
      )}

      <StatusLine issue={issue} />
      {issue.payOnProof && (
        <PayHold
          hold={issue.payOnProof}
          labels={{ held: t("pro.pay.held"), released: t("pro.pay.released"), voided: t("pro.pay.voided") }}
        />
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-start">
        {attempt?.precheck ? (
          <PrecheckCard
            result={attempt.precheck}
            before={issue.beforePhotoUrl}
            after={attempt.afterPhotoUrl}
          />
        ) : (
          <Viewfinder src={issue.beforePhotoUrl} />
        )}

        {canUpload && (
          <section
            aria-labelledby="shoot"
            className="space-y-4 rounded-[var(--radius-surface)] border border-rule/80 bg-sheet shadow-card p-4 sm:p-5"
          >
            <h2 id="shoot" className="text-2xl font-bold">
              {attempt?.precheck ? t("pro.shoot.again") : t("pro.shoot.title")}
            </h2>
            <ul className="grid gap-2 sm:grid-cols-3 lg:grid-cols-1">
              <Tip icon={Crosshair}>{t("pro.tip.spot")}</Tip>
              <Tip icon={Camera}>{t("pro.tip.camera")}</Tip>
              <Tip icon={Clock3}>{t("pro.tip.fresh")}</Tip>
            </ul>
            <label
              className={cx(
                "flex min-h-16 w-full cursor-pointer items-center justify-center gap-3 rounded-[var(--radius-button)] bg-ink px-6 text-xl font-bold text-white transition-transform focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-info hover:-translate-y-0.5",
                busy && "pointer-events-none opacity-70",
              )}
            >
              {busy ? (
                <LoaderCircle
                  aria-hidden
                  className="size-6 animate-spin motion-reduce:animate-none"
                />
              ) : (
                <Camera aria-hidden className="size-6 text-lemon" />
              )}
              {busy ? t("pro.checking") : t("pro.shoot.cta")}
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="sr-only"
                disabled={busy}
                onChange={onPhoto}
              />
            </label>
            <p aria-live="polite" className="sr-only">
              {busy ? t("pro.checking") : ""}
            </p>
            {uploadError && (
              <p
                role="alert"
                className="flex gap-2 rounded-[var(--radius-control)] border-2 border-alert bg-alert-tint p-3"
              >
                <TriangleAlert
                  aria-hidden
                  className="mt-0.5 size-5 shrink-0 text-alert"
                />{" "}
                {uploadError}
              </p>
            )}
          </section>
        )}
      </div>
    </article>
  );
}

/** The problem in the reader's language: the resident's own label if they share it, else English, else the category. */
function problemOf(issue: PublicIssue, lang: string, t: (k: string) => string): string {
  const first = issue.detected[0];
  if (first?.label && issue.lang === lang) return first.label;
  if (lang === "en") return first?.label_en ?? first?.label ?? t(`cat.${issue.category}`);
  return t(`cat.${issue.category}`);
}

/** The before photo with camera-frame corners: "stand here and shoot this". */
function Viewfinder({ src }: { src: string }) {
  const { t } = useLang();
  const corner = "absolute size-8 border-lemon";
  return (
    <figure className="space-y-2">
      <div className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-surface)] bg-ink">
        {src ? (
          <img
            src={src}
            alt={t("pro.before.alt")}
            className="size-full object-cover"
          />
        ) : (
          <div className="grid size-full place-items-center text-white/80">
            <ImageOff aria-hidden className="size-8" />
          </div>
        )}
        <span
          aria-hidden
          className={`${corner} top-3 left-3 rounded-tl-md border-t-4 border-l-4`}
        />
        <span
          aria-hidden
          className={`${corner} top-3 right-3 rounded-tr-md border-t-4 border-r-4`}
        />
        <span
          aria-hidden
          className={`${corner} bottom-3 left-3 rounded-bl-md border-b-4 border-l-4`}
        />
        <span
          aria-hidden
          className={`${corner} right-3 bottom-3 rounded-br-md border-r-4 border-b-4`}
        />
        <span className="absolute top-4 left-1/2 -translate-x-1/2 rounded-md bg-ink/85 px-2 py-0.5 text-sm font-semibold text-white">
          {t("issue.before")}
        </span>
      </div>
      <figcaption className="text-ink-2">{t("pro.before.caption")}</figcaption>
    </figure>
  );
}

function Tip({ icon: I, children }: { icon: typeof Camera; children: string }) {
  return (
    <li className="flex items-start gap-2 rounded-[var(--radius-control)] bg-paper p-3">
      <I aria-hidden className="mt-1 size-4 shrink-0" /> {children}
    </li>
  );
}

function StatusLine({ issue }: { issue: PublicIssue }) {
  const { t } = useLang();
  const key = {
    open: "pro.status.open",
    fixed_pending: "pro.status.fixed",
    confirmed: "pro.status.confirmed",
    not_disputed: "pro.status.notDisputed",
  }[issue.status as string];
  if (!key) return null;
  const tone =
    issue.status === "open"
      ? "plain"
      : issue.status === "fixed_pending"
        ? "wait"
        : "ok";
  return (
    <Card tone={tone} as="div">
      <p>{t(key)}</p>
    </Card>
  );
}

/**
 * Before/after with the stamp, then the four checks, each with a tick or a cross.
 * A failed check spans the row and carries the AI's sentence (or what to do), so
 * the pro reads why it failed right under it; passed checks stay one line.
 */
function PrecheckCard({
  result,
  before,
  after,
}: {
  result: PrecheckResult;
  before: string;
  after?: string;
}) {
  const { lang, t } = useLang();
  const { rows, estimated } = precheckRows(result, lang);
  return (
    <section
      aria-live="polite"
      aria-labelledby="precheck"
      className={cx(
        "space-y-4 rounded-[var(--radius-surface)] border p-4 sm:p-5",
        result.pass
          ? "border-ok/40 bg-ok-tint"
          : "border-alert/40 bg-alert-tint",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="precheck" className="flex items-center gap-2 text-xl font-bold">
          <Sparkles aria-hidden className="size-5" />{" "}
          {result.pass ? t("pro.precheck.pass") : t("pro.precheck.fail")}
        </h2>
        {estimated && <Badge kind="estimated" />}
      </div>
      <PhotoPair
        before={before || undefined}
        after={after}
        pass={result.pass}
      />
      <ul className="grid gap-2 sm:grid-cols-2">
        {rows.map((r) => {
          const detail = r.ok ? "" : (r.detail ?? (r.detailKey ? t(r.detailKey) : ""));
          return (
            <li
              key={r.check}
              className={cx(
                "flex items-start gap-2 rounded-[var(--radius-control)] bg-sheet px-3 py-2.5",
                !r.ok && "ring-1 ring-alert/40 sm:col-span-2",
              )}
            >
              <span
                className={cx(
                  "mt-0.5 grid size-6 shrink-0 place-items-center rounded-full text-white",
                  r.ok ? "bg-ok" : "bg-alert",
                )}
              >
                {r.ok ? (
                  <Check aria-hidden className="size-4" strokeWidth={3} />
                ) : (
                  <X aria-hidden className="size-4" strokeWidth={3} />
                )}
              </span>
              <span className="min-w-0">
                <span className="sr-only">
                  {r.ok ? t("pro.check.yes") : t("pro.check.no")}:{" "}
                </span>
                <span className="font-semibold">{t(r.label)}</span>
                {detail && <span className="mt-0.5 block text-ink-2">{detail}</span>}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Problem({ children }: { children: string }) {
  return (
    <div
      role="alert"
      className="mx-auto flex max-w-2xl gap-3 rounded-[var(--radius-surface)] border-2 border-alert bg-alert-tint p-5"
    >
      <TriangleAlert
        aria-hidden
        className="mt-0.5 size-6 shrink-0 text-alert"
      />
      <p className="text-lg">{children}</p>
    </div>
  );
}
