import { useState, type ChangeEvent, type ReactNode } from "react";
import { useParams, useSearchParams } from "react-router";
import { Camera, CircleCheck, CircleX, LoaderCircle } from "lucide-react";
import { CATEGORY_LABELS, type IssueResponse, type PrecheckResult, type PublicIssue } from "@shared/contract";
import { api } from "../../lib/api.ts";
import { useIssue } from "../../lib/useIssue.ts";
import { resizeImage } from "./resizeImage.ts";

/** The pro's job page, opened from the landlord's link: /p/:id?t=<proToken>. */
export function ProJob() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const token = params.get("t") ?? undefined;
  const { issue, role, error, refetch } = useIssue(id, token);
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
      await api<IssueResponse>(`/api/issues/${encodeURIComponent(id)}/after-photo?t=${encodeURIComponent(token ?? "")}`, {
        method: "POST",
        body: form,
      });
      await refetch();
    } catch (err) {
      setUploadError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!issue) return <p aria-live="polite">Loading the job...</p>;
  if (role === "tenant") {
    return <Notice tone="error">This job link is missing its key. Ask the landlord to send the full link again.</Notice>;
  }

  const attempt = issue.attempts.at(-1);
  const canUpload =
    !!attempt && !attempt.fixedAt && !attempt.outcome && issue.status !== "confirmed" && issue.status !== "not_disputed";

  return (
    <article className="space-y-6 text-base leading-relaxed text-neutral-900">
      <header className="space-y-1">
        <p className="text-sm font-medium text-neutral-700">Repair job{attempt ? `, attempt ${attempt.n}` : ""}</p>
        <h1 className="text-2xl font-semibold">{problemOf(issue)}</h1>
        <p>
          {issue.address}, Apt {issue.unit}
        </p>
      </header>

      <figure className="space-y-2">
        <img
          src={issue.beforePhotoUrl}
          alt="Before: the problem the resident reported"
          className="w-full rounded-md border border-neutral-300 object-cover"
        />
        <figcaption className="text-sm text-neutral-700">Before photo from the resident. Take your photo from the same spot.</figcaption>
      </figure>

      {attempt && attempt.n > 1 && !attempt.afterPhotoUrl && (
        <Notice tone="info">The resident said the last repair did not fix it. This is attempt {attempt.n}.</Notice>
      )}

      <StatusLine issue={issue} />

      {attempt?.precheck && <PrecheckCard result={attempt.precheck} photoUrl={attempt.afterPhotoUrl} />}

      {canUpload && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">{attempt?.precheck ? "Take a new after-photo" : "Done? Take the after-photo"}</h2>
          <p>Use the camera now, from the same spot as the before photo. Photos from the gallery or older than 10 minutes do not pass.</p>
          <label
            className={`inline-flex min-h-12 cursor-pointer items-center gap-2 rounded-md bg-neutral-900 px-5 py-3 font-semibold text-white focus-within:outline focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-blue-600 ${busy ? "pointer-events-none opacity-60" : ""}`}
          >
            {busy ? <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" /> : <Camera aria-hidden className="size-5" />}
            {busy ? "Checking the photo..." : "Take the after-photo"}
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
            {busy ? "Checking the photo" : ""}
          </p>
          {uploadError && <Notice tone="error">{uploadError}</Notice>}
        </section>
      )}
    </article>
  );
}

function problemOf(issue: PublicIssue): string {
  const first = issue.detected[0];
  return first?.label_en ?? first?.label ?? CATEGORY_LABELS[issue.category];
}

function StatusLine({ issue }: { issue: PublicIssue }) {
  switch (issue.status) {
    case "open":
      return <Notice tone="info">Waiting for the landlord to claim this repair. You can add the after-photo once they do.</Notice>;
    case "fixed_pending":
      return (
        <Notice tone="ok">Fixed, pending the resident. They have 72 hours to say it is still broken.</Notice>
      );
    case "confirmed":
      return <Notice tone="ok">Confirmed by the resident. This job is done.</Notice>;
    case "not_disputed":
      return (
        <Notice tone="ok">Closed as not disputed: the resident did not dispute it within 72 hours. They did not confirm it either.</Notice>
      );
    default:
      return null;
  }
}

function PrecheckCard({ result, photoUrl }: { result: PrecheckResult; photoUrl?: string }) {
  return (
    <section
      className={`space-y-3 rounded-md border-2 p-4 ${result.pass ? "border-green-700 bg-green-50" : "border-red-700 bg-red-50"}`}
      aria-live="polite"
    >
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        {result.pass ? (
          <CircleCheck aria-hidden className="size-6 text-green-800" />
        ) : (
          <CircleX aria-hidden className="size-6 text-red-800" />
        )}
        {result.pass ? "Photo check passed" : "Photo check did not pass"}
      </h2>
      {photoUrl && <img src={photoUrl} alt="Your after-photo" className="w-full rounded-md border border-neutral-300" />}
      <ul className="list-disc space-y-1 pl-6">
        {result.reasons.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </section>
  );
}

function Notice({ tone, children }: { tone: "info" | "ok" | "error"; children: ReactNode }) {
  const styles = {
    info: "border-neutral-400 bg-neutral-50",
    ok: "border-green-700 bg-green-50",
    error: "border-red-700 bg-red-50",
  }[tone];
  return (
    <p role={tone === "error" ? "alert" : undefined} className={`rounded-md border-l-4 p-3 ${styles}`}>
      {children}
    </p>
  );
}
