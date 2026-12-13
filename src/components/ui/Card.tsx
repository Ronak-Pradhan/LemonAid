import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/*
  Card = a record block. White sheet, thin rule, very soft shadow (--shadow-card).
  tone="record" adds the left ink rule used for official records (city data, the letter).
*/
type Tone = "plain" | "record" | "ok" | "wait" | "alert";

const tones: Record<Tone, string> = {
  plain: "border border-rule/80 bg-sheet shadow-card",
  record: "border border-rule/80 border-l-4 border-l-ink bg-sheet shadow-card",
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
        <header className="mb-3 flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
          {title && <h3 className="text-lg font-bold">{title}</h3>}
          {action}
        </header>
      )}
      {children}
    </Tag>
  );
}
