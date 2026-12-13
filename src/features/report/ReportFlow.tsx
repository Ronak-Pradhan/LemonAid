import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router";
import { Camera, Check, Copy, ExternalLink, FileText, ImageUp, Link2, Mail, MessageSquare, Send, TriangleAlert } from "lucide-react";
import type {
  AnalyzeResponse,
  CreateIssueRequest,
  CreateIssueResponse,
  LetterResponse,
  PhotoResponse,
  RightsResponse,
} from "@shared/contract";
import { Button, CATEGORY_ICON, Card, SEVERITY_CLASS, SkeletonLines, cx } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { useLang } from "../../lib/i18n.tsx";
import { resizeImage } from "../../lib/resizeImage.ts";
import { Letter } from "./Letter.tsx";

const PHASES = ["report.phase.0", "report.phase.1", "report.phase.2"];

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={`step-${n}`} className="space-y-4 rounded-[var(--radius-surface)] border border-rule bg-sheet p-4 sm:p-6">
      <h2 id={`step-${n}`} className="flex items-center gap-3 text-2xl font-bold">
        <span aria-hidden className="tabular grid size-9 font-sans font-semibold shrink-0 place-items-center rounded-full bg-ink text-lg text-white">{n}</span>
        {title}
      </h2>
      {children}
    </section>
  );
}

const field = "mt-1 block min-h-12 w-full rounded-[var(--radius-control)] border-2 border-rule-strong bg-sheet px-3 text-base text-ink placeholder:text-ink-2/70 focus:border-ink";
const label = "block font-semibold";

export function ReportFlow() {
  const { lang, t } = useLang();
  const navigate = useNavigate();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [resized, setResized] = useState<Blob | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResponse | null>(null);
  const [rights, setRights] = useState<RightsResponse | null>(null);
  const [letter, setLetter] = useState<LetterResponse | null>(null);
  // How the landlord hears about it: an email from the tenant's own mail app, or a link they share.
  const [how, setHow] = useState<"email" | "link">("email");
  const [landlordEmail, setLandlordEmail] = useState("");
  const [sent, setSent] = useState<{ id: string; url: string } | null>(null);
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(landlordEmail.trim());
  const [address, setAddress] = useState("");
  const [unit, setUnit] = useState("");
  const [rent, setRent] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState("");
  const [phase, setPhase] = useState(0);
  const [error, setError] = useState<{ at: string; msg: string } | null>(null);

  useEffect(() => () => URL.revokeObjectURL(preview), [preview]);

  useEffect(() => {
    if (busy !== "analyze") return;
    const timer = setInterval(() => setPhase((p) => Math.min(p + 1, PHASES.length - 1)), 2500);
    return () => clearInterval(timer);
  }, [busy]);

  const found = (analysis?.issues.length ?? 0) > 0;

  function resetResults() {
    setAnalysis(null);
    setRights(null);
    setLetter(null);
    setError(null);
  }

  async function run(at: string, task: () => Promise<void>) {
    setBusy(at);
    setError(null);
    try {
      await task();
    } catch (err) {
      setError({ at, msg: err instanceof Error ? err.message : "That step did not finish." });
    } finally {
      setBusy("");
    }
  }

  const analyze = () => {
    setPhase(0);
    return run("analyze", async () => {
      resetResults();
      const blob = await resizeImage(file!);
      setResized(blob);
      const form = new FormData();
      form.append("image", blob, "photo.jpg");
      form.append("lang", lang);
      const result = await api<AnalyzeResponse>("/api/analyze-photo", { method: "POST", body: form });
      setAnalysis(result);
      if (result.issues.length > 0) {
        const cats = [...new Set(result.issues.map((i) => i.category))];
        setRights(await api<RightsResponse>("/api/rights", { method: "POST", json: { categories: cats, lang } }));
      }
    });
  };

  const writeLetter = () =>
    run("letter", async () => {
      setLetter(
        await api<LetterResponse>("/api/letter", {
          method: "POST",
          json: { address: address.trim(), unit: unit.trim(), issues: analysis!.issues, lang, tenant_name: name.trim() || undefined },
        }),
      );
    });

  const send = () =>
    run("send", async () => {
      const form = new FormData();
      form.append("image", resized ?? file!, "before.jpg");
      const photo = await api<PhotoResponse>("/api/photos", { method: "POST", body: form });
      const body: CreateIssueRequest = {
        address: address.trim(),
        unit: unit.trim(),
        lang,
        monthlyRentUsd: Number(rent) > 0 ? Number(rent) : undefined,
        detected: analysis!.issues,
        beforePhotoUrl: photo.url,
      };
      const created = await api<CreateIssueResponse>("/api/issues", { method: "POST", json: body });
      await api(`/api/issues/${created.issue.id}/notice`, { method: "POST", json: {} });
      sessionStorage.setItem(`landlordUrl:${created.issue.id}`, created.landlordUrl);
      setSent({ id: created.issue.id, url: new URL(created.landlordUrl, location.origin).href });
    });

  const errorFor = (at: string) =>
    error?.at === at && (
      <div role="alert" className="flex gap-3 rounded-[var(--radius-control)] border-2 border-alert bg-alert-tint p-4">
        <TriangleAlert aria-hidden className="mt-0.5 size-6 shrink-0 text-alert" />
        <p>
          <strong>{error.msg}</strong> {t("report.retry")}
        </p>
      </div>
    );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <h1 className="text-4xl font-extrabold">{t("report.title")}</h1>
        <p className="mt-2 text-lg text-ink-2">{t("report.lede")}</p>
      </header>

      <Step n={1} title={t("report.step.photo")}>
        <label
          className={cx(
            "relative flex min-h-52 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-[var(--radius-control)] border-2 border-dashed border-rule-strong bg-paper text-center",
            "hover:border-ink focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-info",
          )}
        >
          {preview ? (
            <img src={preview} alt={t("report.photo.alt")} className="max-h-80 w-full object-contain" />
          ) : (
            <span className="flex flex-col items-center gap-2 p-6">
              <Camera aria-hidden className="size-10" />
              <span className="text-lg font-bold">{t("report.photo.pick")}</span>
              <span className="text-ink-2">{t("report.photo.hint")}</span>
            </span>
          )}
          {preview && (
            <span className="absolute right-3 bottom-3 inline-flex min-h-10 items-center gap-1 rounded-[var(--radius-control)] border border-rule bg-sheet px-3 font-semibold">
              <ImageUp aria-hidden className="size-4" /> {t("report.photo.change")}
            </span>
          )}
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={!!busy}
            onChange={(e) => {
              const next = e.target.files?.[0] ?? null;
              setFile(next);
              setResized(null);
              setPreview(next ? URL.createObjectURL(next) : "");
              resetResults();
            }}
          />
        </label>
        <Button size="lg" block disabled={!file} loading={busy === "analyze"} onClick={analyze}>
          {busy === "analyze" ? t(PHASES[phase]) : t("report.check")}
        </Button>
        <p aria-live="polite" className="sr-only">{busy === "analyze" ? t(PHASES[phase]) : ""}</p>
        {busy === "analyze" && <SkeletonLines lines={3} label={t(PHASES[phase])} />}
        {errorFor("analyze")}
      </Step>

      {analysis && (
        <Step n={2} title={t("report.step.found")}>
          <p lang={lang} className="text-lg">{analysis.summary}</p>
          {!found ? (
            <Card tone="wait">{t("report.none")}</Card>
          ) : (
            <ul className="space-y-3">
              {analysis.issues.map((issue, i) => {
                const Icon = CATEGORY_ICON[issue.category];
                return (
                  <li key={i} className="rounded-[var(--radius-control)] border border-rule p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <span lang={lang} className="flex items-center gap-2 text-lg font-bold">
                        <Icon aria-hidden className="size-5 shrink-0" /> {issue.label}
                      </span>
                      <span className={cx("rounded-md px-2 py-0.5 text-sm font-semibold", SEVERITY_CLASS[issue.severity])}>{t(`sev.${issue.severity}`)}</span>
                    </div>
                    <p lang={lang} className="mt-1">{issue.evidence}</p>
                    <p className="tabular mt-1 text-sm text-ink-2">
                      {Math.round(issue.confidence * 100)}% {t("report.sure")}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
          {rights && (
            <div className="space-y-4 border-t border-rule pt-4">
              <h3 className="text-xl font-bold">{t("report.step.rights")}</h3>
              <ul className="space-y-4">
                {rights.rights.map((r, i) => (
                  <li key={i} lang={lang} className="border-l-4 border-ink pl-4">
                    <p className="font-bold">{r.rule}</p>
                    <p className="mt-1">{r.what_to_do}</p>
                    <a href={r.source_url} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-1 font-semibold text-info underline underline-offset-4">
                      {t("report.source")} <ExternalLink aria-hidden className="size-4" />
                    </a>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-ink-2">{t("report.notAdvice")}</p>
            </div>
          )}
        </Step>
      )}

      {found && (
        <Step n={3} title={t("report.step.letter")}>
          <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
            <label className={label}>
              {t("report.address")}
              <input className={field} placeholder={t("report.address.ph")} autoComplete="street-address" value={address} onChange={(e) => { setAddress(e.target.value); setLetter(null); }} />
            </label>
            <label className={label}>
              {t("report.unit")}
              <input className={field} placeholder="4B" value={unit} onChange={(e) => { setUnit(e.target.value); setLetter(null); }} />
            </label>
            <label className={label}>
              {t("report.rent")} <span className="font-normal text-ink-2">({t("report.optional")})</span>
              <input className={cx(field, "tabular")} inputMode="numeric" placeholder="2400" value={rent} onChange={(e) => setRent(e.target.value.replace(/[^\d]/g, ""))} />
              <span className="mt-1 block text-sm font-normal text-ink-2">{t("report.rent.hint")}</span>
            </label>
            <label className={label}>
              {t("report.name")} <span className="font-normal text-ink-2">({t("report.optional")})</span>
              <input className={field} autoComplete="name" value={name} onChange={(e) => { setName(e.target.value); setLetter(null); }} />
            </label>
          </div>
          <Button
            size="lg"
            icon={<FileText aria-hidden className="size-5" />}
            disabled={!address.trim() || !unit.trim()}
            loading={busy === "letter"}
            onClick={writeLetter}
          >
            {busy === "letter" ? t("report.writing") : t("report.write")}
          </Button>
          {errorFor("letter")}
          {letter && <Letter letter={letter} lang={lang} />}
        </Step>
      )}

      {letter && (
        <Step n={4} title={t("report.step.send")}>
          {!sent ? (
            <>
              <p>{t("report.send.body")}</p>
              <div role="radiogroup" aria-label={t("report.how")} className="grid gap-2 sm:grid-cols-2">
                {(["email", "link"] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={how === k}
                    onClick={() => setHow(k)}
                    className={cx(
                      "flex min-h-14 items-center gap-3 rounded-[var(--radius-control)] border-2 px-4 text-left font-semibold",
                      how === k ? "border-ink bg-lemon-soft text-ink" : "border-rule bg-sheet text-ink-2 hover:border-ink-2",
                    )}
                  >
                    {k === "email" ? <Mail aria-hidden className="size-5 shrink-0" /> : <Link2 aria-hidden className="size-5 shrink-0" />}
                    {t(k === "email" ? "report.how.email" : "report.how.link")}
                  </button>
                ))}
              </div>
              {how === "email" && (
                <label className={label}>
                  {t("report.email")}
                  <input
                    className={field}
                    type="email"
                    inputMode="email"
                    autoComplete="off"
                    placeholder="landlord@example.com"
                    value={landlordEmail}
                    onChange={(e) => setLandlordEmail(e.target.value)}
                  />
                  <span className="mt-1 block text-sm font-normal text-ink-2">{t("report.email.hint")}</span>
                </label>
              )}
              <Button size="lg" block icon={<Send aria-hidden className="size-5" />} disabled={how === "email" && !emailOk} loading={busy === "send"} onClick={send}>
                {busy === "send" ? t("report.sending") : t("report.send")}
              </Button>
              {errorFor("send")}
            </>
          ) : (
            <SendPanel
              sent={sent}
              email={how === "email" ? landlordEmail.trim() : null}
              subject={`Repair request: ${address.trim()}${unit.trim() ? `, Apt ${unit.trim()}` : ""}`}
              letter={letter.letter_en}
              onDone={() => navigate(`/issue/${sent.id}`)}
            />
          )}
        </Step>
      )}

    </div>
  );
}

/**
 * After the record exists: email the landlord from the tenant's own mail app
 * (letter plus link), or share the link by text or copy when there is no
 * email address or the email bounced.
 */
function SendPanel({ sent, email, subject, letter, onDone }: { sent: { id: string; url: string }; email: string | null; subject: string; letter: string; onDone: () => void }) {
  const { t } = useLang();
  const [copied, setCopied] = useState(false);
  const [showLink, setShowLink] = useState(!email);
  // The email and text go to the landlord, so they are in English like the letter.
  const body = `${letter}\n\nRepair record (no account needed): ${sent.url}`;
  const mailto = email ? `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}` : "";
  const shareText = "Repair request from your tenant. Open the record here:";
  const sms = `sms:?&body=${encodeURIComponent(`${shareText} ${sent.url}`)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sent.url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: subject, text: shareText, url: sent.url });
        return;
      } catch {
        /* closed the share sheet */
      }
    }
    location.href = sms;
  };
  const big = "inline-flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-5 text-lg font-bold";
  return (
    <div className="space-y-4">
      <p className="flex items-center gap-2 font-semibold text-ok">
        <Check aria-hidden className="size-5" /> {t("report.sent.saved")}
      </p>
      {email && (
        <div className="space-y-3 rounded-[var(--radius-surface)] border border-rule bg-paper p-4">
          <p>{t("report.mail.ready").replace("{email}", email)}</p>
          <a href={mailto} className={cx(big, "bg-ink text-white hover:bg-ink-2")}>
            <Mail aria-hidden className="size-5" /> {t("report.mail.open")}
          </a>
          <p className="text-sm text-ink-2">{t("report.mail.hint")}</p>
          {!showLink && (
            <button type="button" onClick={() => setShowLink(true)} className="min-h-11 font-semibold text-ink underline underline-offset-4">
              {t("report.mail.bounced")}
            </button>
          )}
        </div>
      )}
      {showLink && (
        <div className="space-y-3 rounded-[var(--radius-surface)] border border-rule bg-paper p-4">
          <p>{t("report.share.body")}</p>
          <div className="flex gap-2">
            <input readOnly aria-label={t("report.share.label")} value={sent.url} onFocus={(e) => e.target.select()} className="min-h-12 min-w-0 flex-1 rounded-[var(--radius-control)] border border-rule bg-sheet px-3 text-sm" />
            <Button variant="secondary" icon={copied ? <Check aria-hidden className="size-5" /> : <Copy aria-hidden className="size-5" />} onClick={copy}>
              {t(copied ? "report.share.copied" : "report.share.copy")}
            </Button>
          </div>
          <button type="button" onClick={share} className={cx(big, "border-2 border-ink bg-sheet text-ink")}>
            <MessageSquare aria-hidden className="size-5" /> {t("report.share.send")}
          </button>
        </div>
      )}
      <Button size="lg" block onClick={onDone}>
        {t("report.sent.open")}
      </Button>
    </div>
  );
}
