import { useEffect, useRef } from "react";
import { Building2, CircleAlert, DoorOpen, Globe, Hand, ListChecks, LoaderCircle, MapPin, Play, ShieldCheck } from "lucide-react";
import { Card, cx } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { seconds, type RunRow, type StepKey } from "./runState.ts";
import { useEscalateT } from "./strings.ts";
import { evText } from "../issue/eventStrings.ts";

const ICON: Record<StepKey, typeof Globe> = {
  started: Play,
  open: Globe,
  problem: ListChecks,
  location: MapPin,
  address: Building2,
  apartment: DoorOpen,
  contact: Hand,
  review: ShieldCheck,
  failed: CircleAlert,
  portal: Globe,
  page: ListChecks,
  handoff: Hand,
  filed: ShieldCheck,
};

/** A run-log row in the reader's language: the server's English line, or the step's template. */
function stepLine(r: RunRow, lang: string): string {
  return lang === "en" || !r.key ? r.text : evText(lang, `ev.step.${r.key}`);
}

/** The run log: every step String took, with its time, as it arrives. */
export function StepLog({ rows, pending }: { rows: RunRow[]; pending: "string" | "you" | null }) {
  const { lang } = useLang();
  const t = useEscalateT();
  const total = rows.reduce((sum, r) => sum + r.ms, 0);
  const list = useRef<HTMLOListElement>(null);
  // If the log ever scrolls inside its card, keep the newest step in view without moving the page.
  useEffect(() => {
    const el = list.current;
    if (el && el.scrollHeight > el.clientHeight) el.scrollTop = el.scrollHeight;
  }, [rows.length, pending]);

  return (
    <Card
      title={t("run.log")}
      action={
        rows.length > 1 && (
          <span className="text-sm text-ink-2">
            {t("run.total")} <span className="tabular font-semibold text-ink">{seconds(total, lang)}</span>
          </span>
        )
      }
    >
      <ol ref={list} aria-live="polite" aria-relevant="additions" className="-mx-2 max-h-[30rem] overflow-y-auto">
        {rows.map((r, i) => {
          const Icon = (r.key && ICON[r.key]) || Globe;
          const yours = r.key === "contact";
          const done = r.key === "review";
          const failed = r.key === "failed";
          const latest = i === rows.length - 1 && pending === "string";
          return (
            <li
              key={`${r.at}-${i}`}
              className={cx(
                "flex items-start gap-3 rounded-[var(--radius-control)] px-2 py-2",
                yours && "bg-wait-tint",
                done && "bg-ok-tint",
                failed && "bg-alert-tint",
                latest && !yours && "bg-lemon-soft",
              )}
            >
              <span
                className={cx(
                  "grid size-8 shrink-0 place-items-center rounded-full border bg-sheet",
                  yours ? "border-wait/40 text-wait" : done ? "border-ok/40 text-ok" : failed ? "border-alert/40 text-alert" : "border-rule text-ink",
                )}
              >
                <Icon aria-hidden className="size-4" />
              </span>
              <p
                className={cx(
                  "min-w-0 flex-1 pt-1 break-words",
                  yours && "font-semibold text-wait",
                  done && "font-semibold text-ok",
                  failed && "font-semibold text-alert",
                )}
              >
                {stepLine(r, lang)}
              </p>
              {i > 0 && <span className="tabular shrink-0 pt-1 text-sm text-ink-2">{seconds(r.ms, lang)}</span>}
            </li>
          );
        })}
        {pending && (
          <li className="flex items-center gap-3 px-2 py-2 text-ink-2">
            <span className="grid size-8 shrink-0 place-items-center">
              <LoaderCircle aria-hidden className="size-5 animate-spin" />
            </span>
            <span>{pending === "you" ? t("run.waitingYou") : t("run.working")}</span>
          </li>
        )}
      </ol>
    </Card>
  );
}
