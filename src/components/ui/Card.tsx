import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/*
  Card = a record block. Flat sheet with a rule, no drop shadow.
  tone="record" adds the left ink rule used for official records (city data, the letter).
*/
type Tone = "plain" | "record" | "ok" | "wait" | "alert";

const tones: Record<Tone, string> = {
  plain: "border border-rule bg-sheet shadow-[0_1px_2px_rgba(0,0,0,0.04),0_10px_30px_rgba(0,0,0,0.05)]",
  record: "border border-rule border-l-4 border-l-ink bg-sheet shadow-[0_1px_2px_rgba(0,0,0,0.04)]",
  ok: "border border-ok/40 bg-ok-tint",
  wait: "border border-wait/40 bg-wait-tint",
  alert: "border border-alert/40 bg-alert-tint",
};

export type CardProps = HTMLAttributes<HTMLElement> & {
  tone?: Tone;
  title?: ReactNode;
  action?: ReactNode;
  as?: "section" | "article" | "div";
};

export function Card({ tone = "plain", title, action, as: Tag = "section", className, children, ...rest }: CardProps) {
  return (
    <Tag {...rest} className={cx("rounded-[var(--radius-surface)] p-4 sm:p-5", tones[tone], className)}>
      {(title || action) && (
        <header className="mb-3 flex items-start justify-between gap-3">
          {title && <h3 className="text-lg font-semibold">{title}</h3>}
          {action}
        </header>
      )}
      {children}
    </Tag>
  );
}
