import { Check } from "lucide-react";
import type { PublicIssue } from "@shared/contract";
import { cx } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";

/** Four-step tracker: letter sent, repair claimed, photo checked, resident confirms. */
export function Progress({ issue }: { issue: PublicIssue }) {
  const { t } = useLang();
  const closed = issue.status === "confirmed" || issue.status === "not_disputed";
  // Only the current attempt counts: a rejected photo, or a fix the resident disputed, is not "checked".
  const current = issue.attempts.at(-1);
  const steps = [
    { key: "step.sent", done: !!issue.noticeSentAt },
    { key: "step.claimed", done: !!issue.claimedAt || issue.attempts.length > 0 },
    { key: "step.checked", done: !!current?.precheck?.pass && current.outcome !== "still_leaking" },
    { key: issue.status === "escalated" ? "step.escalated" : issue.status === "not_disputed" ? "status.not_disputed" : "step.closed", done: closed || issue.status === "escalated" },
  ];
  // The first open step is "now", unless a later step is already done (escalated past it).
  const first = steps.findIndex((s) => !s.done);
  const now = steps.slice(first + 1).some((s) => s.done) ? -1 : first;
  return (
    <ol aria-label={t("step.label")} className="grid grid-cols-4">
      {steps.map((s, i) => {
        const state = s.done ? "done" : i === now ? "now" : "todo";
        return (
          <li key={s.key} aria-current={state === "now" ? "step" : undefined} className="relative flex flex-col items-center gap-2 text-center">
            {i > 0 && (
              <span aria-hidden className="absolute top-4 right-1/2 -z-0 h-1 w-full -translate-y-1/2 overflow-hidden rounded-full bg-rule">
                <span className={cx("block h-full origin-left bg-ink transition-transform duration-700 ease-[var(--ease-out)]", s.done || state === "now" ? "scale-x-100" : "scale-x-0")} />
              </span>
            )}
            <span
              className={cx(
                "relative z-10 grid size-8 place-items-center rounded-full border-2 text-sm font-bold",
                state === "done" && "border-ink bg-ink text-lemon",
                state === "now" && "border-ink bg-lemon text-ink ring-4 ring-lemon/40",
                state === "todo" && "border-rule-strong bg-sheet text-ink-2",
              )}
            >
              {state === "done" ? <Check aria-hidden className="size-4" strokeWidth={3} /> : i + 1}
            </span>
            <span className={cx("text-xs leading-tight sm:text-sm", state === "todo" ? "text-ink-2" : "font-semibold")}>{t(s.key)}</span>
          </li>
        );
      })}
    </ol>
  );
}
