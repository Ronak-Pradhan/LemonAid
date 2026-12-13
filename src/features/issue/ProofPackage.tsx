import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { ArrowLeft, Check, Printer, ShieldCheck, X } from "lucide-react";
import type { IssueStatus, ProofAttempt, ProofOutcome, ProofPackage as Proof, ProofTone, Severity } from "@shared/contract";
import { Badge, Button, Card, Skeleton, SkeletonLines, Wordmark, cx } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { useProofT } from "./proofStrings.ts";

/*
  /issue/:id/proof (T17, F3): the repair record as a document for HPD, a court
  or a lawyer. The server builds every line and every ET time
  (GET /api/issues/:id/proof); this page only lays it out. Browser print to PDF
  fits a typical record (two attempts) on two US Letter pages.
*/

// Print rules live with the page so the rest of the app is untouched: the app
// header, footer and this page's toolbar disappear, and the sheet becomes paper.
const PRINT_CSS = `
@page { size: letter; margin: 0.45in 0.5in; }
@media print {
  html { font-size: 11px; background: #fff; }
  body { background: #fff; }
  #root > div > header, #root > div > footer, .proof-noprint { display: none !important; }
  #main { padding: 0 !important; max-width: none !important; }
  .proof-sheet { border: 0 !important; border-radius: 0 !important; padding: 0 !important; max-width: none !important; }
  .proof-keep { break-inside: avoid; }
  .proof-sheet * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
}
`;

const TONE: Record<ProofTone, { box: string; text: string }> = {
  ok: { box: "border-l-ok bg-ok-tint", text: "text-ok" },
  neutral: { box: "border-l-ink-2 bg-paper", text: "text-ink" },
  wait: { box: "border-l-wait bg-wait-tint", text: "text-wait" },
  alert: { box: "border-l-alert bg-alert-tint", text: "text-alert" },
};

const SEVERITY: Record<Severity, string> = { high: "Serious", medium: "Needs repair", low: "Minor" };
const FIXED_STATUSES: IssueStatus[] = ["fixed_pending", "confirmed", "not_disputed"];

export function ProofPackage() {
  const { id = "" } = useParams();
  const [params] = useSearchParams();
  const token = params.get("t") ?? "";
  const location = useLocation();
  const navigate = useNavigate();
  const { t } = useProofT();
  const [proof, setProof] = useState<Proof | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    const q = token ? `?t=${encodeURIComponent(token)}` : "";
    api<Proof>(`/api/issues/${encodeURIComponent(id)}/proof${q}`).then(
      (p) => alive && setProof(p),
      (e: Error) => alive && setError(e.message),
    );
    return () => {
      alive = false;
    };
  }, [id, token]);

  // The browser offers the title as the PDF file name.
  useEffect(() => {
    if (!proof) return;
    const before = document.title;
    document.title = `LemonAid repair proof - ${proof.address}, Apt ${proof.unit}`;
    return () => {
      document.title = before;
    };
  }, [proof]);

  if (error && !proof) {
    return (
      <div className="mx-auto max-w-xl py-6 sm:py-12">
        <Card tone="alert" as="section" aria-labelledby="proof-missing">
          <h1 id="proof-missing" className="text-2xl font-bold">{t("proof.notFound")}</h1>
          <p className="mt-2">{t("proof.notFound.body")}</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[880px] space-y-4">
      <style>{PRINT_CSS}</style>
      <div className="proof-noprint flex flex-wrap items-center justify-between gap-3">
        <Link
          to={`/issue/${encodeURIComponent(id)}`}
          onClick={(e) => {
            // The landlord came from their own screen: go back there, not to the resident's view.
            if (location.key !== "default") {
              e.preventDefault();
              navigate(-1);
            }
          }}
          className="inline-flex min-h-11 items-center gap-2 rounded-md font-semibold underline-offset-4 hover:underline"
        >
          <ArrowLeft aria-hidden className="size-5" /> {t("proof.back")}
        </Link>
        <Button icon={<Printer aria-hidden className="size-5" />} onClick={() => window.print()} disabled={!proof} className="max-sm:w-full">
          {t("proof.print")}
        </Button>
      </div>
      {t("proof.englishNote") && <p className="proof-noprint text-ink-2">{t("proof.englishNote")}</p>}

      {proof ? (
        <ProofDocument proof={proof} />
      ) : (
        <div className="space-y-4 rounded-[4px] border border-rule bg-sheet p-6 sm:p-10" aria-busy>
          <Skeleton className="h-9 w-2/3" label={t("proof.loading")} />
          <SkeletonLines lines={5} label={t("proof.loading")} />
          <Skeleton className="h-48 w-full" />
        </div>
      )}
    </div>
  );
}

/** The document itself: English, serif, record styling. */
function ProofDocument({ proof }: { proof: Proof }) {
  // A fix the resident disputed is not "fixed": only a record that is fixed now shows when.
  const fixedNow = FIXED_STATUSES.includes(proof.status);
  const lastFix = fixedNow ? [...proof.attempts].reverse().find((a) => a.fixedAt)?.fixedAt : undefined;
  const facts: [string, string][] = [
    ["Reported", proof.reportedAt.et],
    ["Notice sent to landlord", proof.noticeSentAt?.et ?? "Not sent"],
    ["Landlord claimed it", proof.claimedAt?.et ?? "Not claimed"],
    ["Marked fixed", lastFix?.et ?? "Not yet"],
    ["Time to fix", (fixedNow && proof.noticeToFix) || "Not fixed yet"],
    ["Repair attempts", String(proof.attempts.length)],
  ];

  return (
    <article
      lang="en"
      aria-labelledby="proof-title"
      className="proof-sheet rounded-[4px] border border-rule border-t-4 border-t-ink bg-sheet px-4 py-6 font-serif text-[1.0625rem] leading-[1.55] sm:px-10 sm:py-9"
    >
      <header className="space-y-3 border-b-2 border-ink pb-4">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 font-sans">
          <Wordmark />
          <p className="tabular text-sm text-ink-2">Record {proof.id}</p>
        </div>
        <h1 id="proof-title" className="text-[2rem] font-bold tracking-tight sm:text-[2.25rem]">
          {proof.title}
        </h1>
        <p className="text-xl font-semibold">
          {proof.address}, Apt {proof.unit}
        </p>
        <div className="flex flex-wrap items-center gap-2 font-sans text-sm">
          <span className="rounded-md border border-rule px-2 py-1 font-medium">{proof.categoryLabel}</span>
          <span className="rounded-md bg-info-tint px-2 py-1 font-semibold text-info">Likely HPD {proof.hpdClassLabel.replace(/^Class/, "class")}</span>
        </div>
        <p className="text-base text-ink-2">{proof.ifCitedText}</p>
      </header>

      <section aria-label="Result" className="proof-keep mt-5">
        <Outcome outcome={proof.result} large />
        {proof.verifiedResident && (
          <p className="mt-2 flex items-start gap-2 text-base">
            <ShieldCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-ok" />
            <span>{proof.verifiedResident}</span>
          </p>
        )}
      </section>

      <dl className="proof-keep mt-5 grid grid-cols-2 gap-x-6 gap-y-3 border-y border-rule py-4 sm:grid-cols-3">
        {facts.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="font-sans text-sm text-ink-2">{label}</dt>
            <dd className="tabular font-semibold">{value}</dd>
          </div>
        ))}
      </dl>

      {proof.problems.length > 0 && (
        <section aria-labelledby="proof-problem" className="proof-keep mt-5">
          <h2 id="proof-problem" className="text-xl font-bold">What the resident reported</h2>
          <ul className="mt-1 space-y-1">
            {proof.problems.map((p, i) => (
              <li key={i}>
                <span className="font-semibold">{p.label}</span>
                <span className="font-sans text-sm text-ink-2"> ({SEVERITY[p.severity]})</span>
                {p.evidence && <span>. {p.evidence}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="proof-attempts" className="mt-6">
        <h2 id="proof-attempts" className="text-xl font-bold">Repair attempts</h2>
        {proof.attempts.length === 0 ? (
          <p className="mt-1 text-ink-2">No repair attempts yet. Attempt 1 starts when the landlord claims the repair.</p>
        ) : (
          <ol className="mt-2 space-y-4">
            {proof.attempts.map((a) => (
              <li key={a.n} className="proof-keep">
                <AttemptBlock attempt={a} proof={proof} />
              </li>
            ))}
          </ol>
        )}
      </section>

      <section aria-labelledby="proof-stopgaps" className="proof-keep mt-6">
        <h2 id="proof-stopgaps" className="text-xl font-bold">Stopgaps sent</h2>
        {proof.stopgaps.length === 0 ? (
          <p className="mt-1 text-ink-2">None were sent.</p>
        ) : (
          <ul className="mt-1 space-y-1">
            {proof.stopgaps.map((s, i) => (
              <li key={i}>
                <span className="font-semibold">{s.item}</span>, <span className="tabular">{s.amount}</span>, sent by the landlord through {s.via}
                {s.sentAt && <span className="tabular"> on {s.sentAt.et}</span>}.{" "}
                {s.status === "paid" ? <span>Paid{s.paidAt && <span className="tabular"> {s.paidAt.et}</span>}.</span> : <span>Payment pending.</span>}
              </li>
            ))}
          </ul>
        )}
      </section>
      {proof.payOnProof && <p className="proof-keep mt-4">{proof.payOnProof}</p>}

      <section aria-labelledby="proof-timeline" className="mt-6">
        <h2 id="proof-timeline" className="text-xl font-bold">Timeline</h2>
        <p className="font-sans text-sm text-ink-2">Every time is New York time (ET).</p>
        <ol className="mt-2 divide-y divide-rule border-y border-rule">
          {proof.timeline.map((e, i) => (
            <li key={i} className="grid gap-x-4 py-2 sm:grid-cols-[12.5rem_1fr]">
              <p className="font-sans text-sm">
                <time dateTime={e.at.iso} className="tabular font-semibold">{e.at.et}</time>
                <span className="text-ink-2">
                  <span aria-hidden className="sm:hidden"> · </span>
                  <span className="sm:block">{e.actor}</span>
                </span>
              </p>
              <p className="text-base">{e.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <footer className="mt-6 border-t-2 border-ink pt-3 font-sans text-sm text-ink-2">{proof.footer}</footer>
    </article>
  );
}

function Outcome({ outcome, large }: { outcome: ProofOutcome; large?: boolean }) {
  const tone = TONE[outcome.tone];
  return (
    <div className={cx("rounded-[4px] border-l-4 px-4 py-3", tone.box)}>
      <p className={cx("font-bold", large ? "text-2xl" : "text-lg", tone.text)}>{outcome.label}</p>
      {outcome.at && <p className="tabular font-sans text-sm font-semibold">{outcome.at.et}</p>}
      <p className={large ? "mt-1" : "text-base"}>{outcome.how}</p>
    </div>
  );
}

function AttemptBlock({ attempt: a, proof }: { attempt: ProofAttempt; proof: Proof }) {
  const p = a.precheck;
  return (
    <article aria-labelledby={`attempt-${a.n}`} className="rounded-[4px] border border-rule p-3 sm:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 id={`attempt-${a.n}`} className="text-lg font-bold">Attempt {a.n}</h3>
        <p className="tabular font-sans text-sm text-ink-2">Started {a.startedAt.et}</p>
      </div>
      <div className="mt-2 grid gap-4 sm:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div className="grid grid-cols-2 gap-2">
          {proof.beforePhotoUrl ? (
            <Photo src={proof.beforePhotoUrl} label="Before" lead="Reported" time={proof.reportedAt.et} />
          ) : (
            <div className="grid aspect-[4/3] place-items-center rounded-[4px] border border-dashed border-rule-strong p-2 text-center font-sans text-sm text-ink-2">
              No photo of the problem
            </div>
          )}
          {a.afterPhotoUrl ? (
            <Photo src={a.afterPhotoUrl} label="After" lead={a.photoBy ? `By ${a.photoBy.toLowerCase()},` : ""} time={a.photoAt?.et} />
          ) : (
            <div className="grid aspect-[4/3] place-items-center rounded-[4px] border border-dashed border-rule-strong p-2 text-center font-sans text-sm text-ink-2">
              No after-photo yet
            </div>
          )}
        </div>
        <div className="space-y-2">
          {p ? (
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className={cx("font-bold", p.pass ? "text-ok" : "text-alert")}>{p.pass ? "Passed the photo check" : "Did not pass the photo check"}</p>
                {p.estimated && (
                  <Badge kind="estimated" className="font-sans">
                    Estimated
                  </Badge>
                )}
              </div>
              <ul className="mt-1 grid gap-x-3 font-sans text-sm sm:grid-cols-1">
                {p.checks.map((c) => (
                  <li key={c.label} className="flex items-start gap-1.5">
                    {c.ok ? (
                      <Check aria-label="Yes" className="mt-0.5 size-4 shrink-0 text-ok" />
                    ) : (
                      <X aria-label="No" className="mt-0.5 size-4 shrink-0 text-alert" />
                    )}
                    <span>{c.label}</span>
                  </li>
                ))}
              </ul>
              {p.reasons.length > 0 && <p className="mt-1 text-base">{p.reasons.join(" ")}</p>}
            </div>
          ) : (
            <p className="text-ink-2">Waiting for the after-photo.</p>
          )}
          {a.rejected.length > 0 && (
            <div className="font-sans text-sm">
              <p className="font-semibold">Earlier {a.rejected.length === 1 ? "photo" : "photos"} in this attempt</p>
              <ul className="space-y-0.5">
                {a.rejected.map((r, i) => (
                  <li key={i}>
                    <span className="tabular font-semibold">{r.at.et}</span>: {r.text}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
      {a.outcome && (
        <div className="mt-3">
          <Outcome outcome={a.outcome} />
        </div>
      )}
    </article>
  );
}

/** "Dec 13, 2026, 1:49 AM ET": may wrap after the date, never inside the date or the time. */
function NoBreakTime({ et }: { et: string }) {
  const m = /^(.*?\d{4},?) (.+)$/.exec(et);
  if (!m) return <span className="tabular whitespace-nowrap">{et}</span>;
  return (
    <span className="tabular">
      <span className="whitespace-nowrap">{m[1]}</span> <span className="whitespace-nowrap">{m[2]}</span>
    </span>
  );
}

/** A photo with its label and when it was taken; the time never breaks mid-time. */
function Photo({ src, label, lead, time }: { src: string; label: string; lead?: string; time?: string }) {
  return (
    <figure className="min-w-0">
      <img src={src} alt={`${label} photo`} className="aspect-[4/3] w-full rounded-[4px] border border-rule bg-paper object-cover" />
      <figcaption className="mt-1 font-sans text-sm leading-snug">
        <span className="font-semibold">{label}</span>
        {time && (
          <span className="block text-ink-2">
            {lead && <>{lead} </>}
            <NoBreakTime et={time} />
          </span>
        )}
      </figcaption>
    </figure>
  );
}
