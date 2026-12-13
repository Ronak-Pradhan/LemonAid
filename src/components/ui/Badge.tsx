import type { ReactNode } from "react";
import { FlaskConical, Info } from "lucide-react";
import { cx } from "./cx";

/*
  Badge = small factual label. kind="prototype" and kind="demo" are required by the
  plan wherever a capability is mocked or numbers are seeded.
*/
type Kind = "neutral" | "info" | "prototype" | "demo" | "estimated";

const kinds: Record<Kind, string> = {
  neutral: "bg-paper text-ink-2 border border-rule",
  info: "bg-info-tint text-info",
  prototype: "bg-lemon-soft text-ink border border-dashed border-ink/50",
  demo: "bg-lemon-soft text-ink border border-dashed border-ink/50",
  estimated: "bg-wait-tint text-wait",
};

const defaults: Partial<Record<Kind, string>> = {
  prototype: "Prototype of a Bilt capability",
  demo: "Demo data",
  estimated: "Estimated",
};

export function Badge({ kind = "neutral", children, className }: { kind?: Kind; children?: ReactNode; className?: string }) {
  const icon = kind === "prototype" || kind === "demo" ? <FlaskConical aria-hidden className="size-4" /> : kind === "estimated" ? <Info aria-hidden className="size-4" /> : null;
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-sm font-medium", kinds[kind], className)}>
      {icon}
      {children ?? defaults[kind]}
    </span>
  );
}
