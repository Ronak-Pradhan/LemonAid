import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Building, Camera, Check, Droplets, HardHat, LoaderCircle, RotateCcw, Send, Siren, ThumbsUp, User } from "lucide-react";
import { StatusPill, cx } from "../../components/ui/index.ts";
import type { IssueStatus } from "@shared/contract";
import { useLang } from "../../lib/i18n.tsx";
import { LiveClock } from "../issue/LiveClock.tsx";
import { PhotoPair, Stamp } from "../issue/Proof.tsx";
import { formatUsd } from "../issue/time.ts";
import { useCountUp } from "../issue/useCountUp.ts";

type Role = "tenant" | "landlord" | "pro";
type Attempt = { n: number; pass?: boolean };

const ROLES: { id: Role; icon: typeof User }[] = [
  { id: "tenant", icon: User },
  { id: "landlord", icon: Building },
  { id: "pro", icon: HardHat },
];

/*
  A playable example of the shared repair record on the home page. One record,
  three views (tenant, landlord, pro); every button works on local state only.
  Clearly labeled "Example".
*/
export function PlayDemo() {
  const { t } = useLang();
  const [role, setRole] = useState<Role>("tenant");
  const [status, setStatus] = useState<IssueStatus>("fixed_pending");
  const [attempts, setAttempts] = useState<Attempt[]>([{ n: 1, pass: false }, { n: 2, pass: true }]);
  const [from] = useState(() => new Date(Date.now() - (6 * 86_400 + 14 * 3600 + 3 * 60) * 1000).toISOString());
  const [burst, setBurst] = useState(0);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  const reset = () => {
    setStatus("fixed_pending");
    setAttempts([{ n: 1, pass: false }, { n: 2, pass: true }]);
  };
  const confirm = () => {
    setStatus("confirmed");
    setBurst((b) => b + 1);
  };
  const stillLeaking = () => {
    setAttempts((a) => [...a.slice(0, -1), { n: a.at(-1)!.n, pass: false }, { n: a.at(-1)!.n + 1 }]);
    setStatus("claimed");
  };
  const proPassed = () => {
    setAttempts((a) => [...a.slice(0, -1), { n: a.at(-1)!.n, pass: true }]);
    setStatus("fixed_pending");
  };

  const onKey = (e: KeyboardEvent, i: number) => {
    const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!d) return;
    const next = (i + d + ROLES.length) % ROLES.length;
    setRole(ROLES[next].id);
    tabs.current[next]?.focus();
  };

  return (
    <figure className="relative animate-[rise-in_700ms_120ms_var(--ease-out)_both]" aria-label={t("home.example")}>
      <div aria-hidden className="pointer-events-none absolute -inset-6 -z-10 rounded-[40px] bg-lemon/40 blur-2xl" />
      <div className="rounded-[22px] border border-rule bg-sheet p-4 shadow-[0_30px_60px_-24px_rgba(20,33,61,0.45)] sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-center gap-2 font-semibold">
            <Droplets aria-hidden className="size-5 text-info" /> {t("home.example.cat")}
          </p>
          <span className="rounded-md bg-paper px-2 py-0.5 text-xs font-bold tracking-wide text-ink-2 uppercase">{t("home.example.tag")}</span>
        </div>
        <p className="mt-1 text-sm text-ink-2">{t("home.example.apt")}</p>

        <div role="tablist" aria-label={t("play.viewAs")} className="mt-4 grid grid-cols-3 gap-1 rounded-[var(--radius-control)] bg-paper p-1">
          {ROLES.map((r, i) => {
            const I = r.icon;
            const on = role === r.id;
            return (
              <button
                key={r.id}
                ref={(el) => {
                  tabs.current[i] = el;
                }}
                role="tab"
                id={`play-tab-${r.id}`}
                aria-selected={on}
                aria-controls="play-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => setRole(r.id)}
                onKeyDown={(e) => onKey(e, i)}
                className={cx(
                  "flex min-h-11 items-center justify-center gap-1.5 rounded-[8px] text-sm font-bold transition-colors",
                  on ? "bg-ink text-white shadow-sm" : "text-ink-2 hover:bg-sheet",
                )}
              >
                <I aria-hidden className={cx("size-4", on && "text-lemon")} /> {t(`play.role.${r.id}`)}
              </button>
            );
          })}
        </div>

        <div id="play-panel" role="tabpanel" aria-labelledby={`play-tab-${role}`} className="mt-4" key={role}>
          <div className="animate-[card-in_320ms_var(--ease-out)]">
            {role === "tenant" && <TenantView from={from} status={status} attempts={attempts} onConfirm={confirm} onStill={stillLeaking} onReset={reset} burst={burst} />}
            {role === "landlord" && <LandlordView from={from} status={status} />}
            {role === "pro" && <ProView status={status} onPassed={proPassed} />}
          </div>
        </div>
      </div>
      <figcaption className="mt-3 text-center text-sm text-ink-2">{t("play.hint")}</figcaption>
    </figure>
  );
}

function ClockBoard({ from }: { from: string }) {
  const { t } = useLang();
  return (
    <div className="relative overflow-hidden rounded-[var(--radius-surface)] bg-ink p-4 text-white">
      <div aria-hidden className="pointer-events-none absolute -top-20 -right-16 size-48 rounded-full bg-lemon/25 blur-3xl" />
      <p className="relative mb-3 text-xs font-bold tracking-wider text-white/80 uppercase">{t("issue.clock.title")}</p>
      <div className="relative">
        <LiveClock from={from} />
      </div>
    </div>
  );
}

function TenantView(p: { from: string; status: IssueStatus; attempts: Attempt[]; onConfirm: () => void; onStill: () => void; onReset: () => void; burst: number }) {
  const { t } = useLang();
  const shown = p.attempts.slice(-2);
  return (
    <div className="space-y-3">
      <ClockBoard from={p.from} />
      <ul className="grid gap-2">
        {shown.map((a) => (
          <li
            key={a.n}
            className={cx(
              "flex items-center justify-between gap-2 rounded-[var(--radius-control)] border p-3",
              a.pass === undefined ? "border-rule bg-paper" : a.pass ? "border-ok/40 bg-ok-tint" : "border-alert/40 bg-alert-tint",
            )}
          >
            <span className="min-w-0">
              <span className="block text-sm font-bold">
                {t("issue.attempt")} {a.n}
              </span>
              <span className="block text-sm text-ink-2">
                {a.pass === undefined ? t("play.waitingPro") : a.pass ? t("home.example.reason2") : a.n === 1 ? t("home.example.reason1") : t("play.residentSaid")}
              </span>
            </span>
            {a.pass !== undefined && <Stamp pass={a.pass} className="shrink-0" />}
          </li>
        ))}
      </ul>

      {p.status === "fixed_pending" && (
        <div className="grid grid-cols-2 gap-2">
          <button onClick={p.onConfirm} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-ink px-3 font-bold text-white transition-transform hover:-translate-y-0.5 active:scale-[0.98]">
            <ThumbsUp aria-hidden className="size-4" /> {t("issue.confirm")}
          </button>
          <button onClick={p.onStill} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-[var(--radius-control)] bg-alert px-3 font-bold text-white transition-transform hover:-translate-y-0.5 active:scale-[0.98]">
            <Siren aria-hidden className="size-4" /> {t("issue.still")}
          </button>
        </div>
      )}
      {p.status === "confirmed" && (
        <div className="relative flex items-center justify-between gap-3 overflow-hidden rounded-[var(--radius-control)] border-2 border-ok bg-ok-tint p-3" role="status">
          <Burst key={p.burst} />
          <span className="flex items-center gap-2 font-bold text-ok">
            <Check aria-hidden className="size-5" strokeWidth={3} /> {t("status.confirmed")}
          </span>
          <ResetButton onClick={p.onReset} />
        </div>
      )}
      {p.status === "claimed" && (
        <div className="flex items-center justify-between gap-3 rounded-[var(--radius-control)] border border-wait/40 bg-wait-tint p-3" role="status">
          <span className="text-sm font-semibold">{t("play.reopened")}</span>
          <ResetButton onClick={p.onReset} />
        </div>
      )}
      {p.status !== "confirmed" && p.status !== "claimed" && <StatusPill status={p.status} />}
    </div>
  );
}

function LandlordView({ from, status }: { from: string; status: IssueStatus }) {
  const { lang, t } = useLang();
  const low = useCountUp(71);
  const high = useCountUp(118);
  const [sent, setSent] = useState(false);
  return (
    <div className="space-y-3">
      <div className="rounded-[var(--radius-surface)] border border-rule p-4">
        <p className="text-sm font-bold tracking-wider text-ink-2 uppercase">{t("play.exposure")}</p>
        <p className="tabular mt-1 text-4xl font-extrabold">
          {formatUsd(low, lang)} - {formatUsd(high, lang)}
        </p>
        <p className="tabular mt-1 font-semibold text-alert">
          + {formatUsd(12, lang)} - {formatUsd(20, lang)} {t("issue.meter.eachDay")}
        </p>
      </div>
      <ClockBoard from={from} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <StatusPill status={status} />
        <button
          onClick={() => setSent(true)}
          disabled={sent}
          className={cx(
            "inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] px-4 font-bold transition-transform",
            sent ? "bg-ok-tint text-ok" : "border-2 border-ink hover:-translate-y-0.5",
          )}
        >
          {sent ? <Check aria-hidden className="size-4" strokeWidth={3} /> : <Send aria-hidden className="size-4" />}
          {sent ? t("play.sentPro") : t("play.sendPro")}
        </button>
      </div>
    </div>
  );
}

function ProView({ status, onPassed }: { status: IssueStatus; onPassed: () => void }) {
  const { t } = useLang();
  const [phase, setPhase] = useState<"ready" | "checking" | "done">(status === "claimed" ? "ready" : "done");
  useEffect(() => {
    if (phase !== "checking") return;
    const id = setTimeout(() => {
      setPhase("done");
      onPassed();
    }, 1400);
    return () => clearTimeout(id);
  }, [phase, onPassed]);

  return (
    <div className="mx-auto max-w-[300px] rounded-[28px] border-[6px] border-ink bg-sheet p-3 shadow-lg">
      <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-rule" aria-hidden />
      {phase === "done" ? (
        <div className="space-y-3">
          <PhotoPair before="/demo/before.svg" after="/demo/after-fixed.svg" pass />
          <ul className="space-y-1 text-sm font-semibold">
            {["pro.check.spot", "pro.check.gone", "pro.check.new", "pro.check.fresh"].map((k) => (
              <li key={k} className="flex items-center gap-2">
                <span className="grid size-5 place-items-center rounded-full bg-ok text-white">
                  <Check aria-hidden className="size-3" strokeWidth={3.5} />
                </span>
                {t(k)}
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative aspect-[4/3] overflow-hidden rounded-[var(--radius-control)]">
            <img src="/demo/before.svg" alt={t("pro.before.alt")} className="size-full object-cover" />
            {["top-2 left-2 border-t-4 border-l-4", "top-2 right-2 border-t-4 border-r-4", "bottom-2 left-2 border-b-4 border-l-4", "right-2 bottom-2 border-r-4 border-b-4"].map((c) => (
              <span key={c} aria-hidden className={`absolute size-6 border-lemon ${c}`} />
            ))}
          </div>
          <button
            onClick={() => setPhase("checking")}
            disabled={phase === "checking"}
            className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-[var(--radius-control)] bg-ink px-3 font-bold text-white disabled:opacity-80"
          >
            {phase === "checking" ? <LoaderCircle aria-hidden className="size-5 animate-spin motion-reduce:animate-none" /> : <Camera aria-hidden className="size-5 text-lemon" />}
            {phase === "checking" ? t("pro.checking") : t("pro.shoot.cta")}
          </button>
        </div>
      )}
      {status !== "claimed" && phase === "done" && <p className="mt-3 text-center text-xs text-ink-2">{t("play.proHint")}</p>}
    </div>
  );
}

function ResetButton({ onClick }: { onClick: () => void }) {
  const { t } = useLang();
  return (
    <button onClick={onClick} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[var(--radius-control)] px-3 text-sm font-bold underline-offset-4 hover:underline">
      <RotateCcw aria-hidden className="size-4" /> {t("play.again")}
    </button>
  );
}

/** A small burst of lemon and green dots when the resident confirms. Hidden under reduced motion. */
function Burst() {
  const dots = Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2;
    const dist = 60 + (i % 3) * 22;
    return { x: Math.cos(angle) * dist, y: Math.sin(angle) * dist * 0.6, c: i % 2 ? "bg-lemon" : "bg-ok" };
  });
  return (
    <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/4 motion-reduce:hidden">
      {dots.map((d, i) => (
        <span
          key={i}
          className={`absolute size-2 rounded-full ${d.c} animate-[burst_700ms_var(--ease-out)_both]`}
          style={{ "--bx": `${d.x}px`, "--by": `${d.y}px` } as CSSProperties}
        />
      ))}
    </span>
  );
}

