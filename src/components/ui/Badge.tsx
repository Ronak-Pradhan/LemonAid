import type { ReactNode } from "react";
import { FlaskConical, Info } from "lucide-react";
import { cx } from "./cx";
import { useT } from "../../lib/i18n";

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

/** Default text per kind, as i18n keys (es: "Datos de demostración", ...). */
const defaults: Partial<Record<Kind, string>> = {
  prototype: "badge.prototype",
  demo: "badge.demo",
  estimated: "badge.estimated",
};

export function Badge({ kind = "neutral", children, className }: { kind?: Kind; children?: ReactNode; className?: string }) {
  const t = useT();
  const fallback = defaults[kind];
  const icon = kind === "prototype" || kind === "demo" ? <FlaskConical aria-hidden className="size-4" /> : kind === "estimated" ? <Info aria-hidden className="size-4" /> : null;
  return (
    <span className={cx("inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md px-2 py-1 text-sm font-medium", kinds[kind], className)}>
      {icon}
      {children ?? (fallback ? t(fallback) : null)}
    </span>
  );
}
