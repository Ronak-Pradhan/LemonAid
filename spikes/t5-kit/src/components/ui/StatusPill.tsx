import { CircleAlert, CircleCheck, CircleDot, Clock3, Handshake, Siren } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cx } from "./cx";
import { useT } from "../../lib/i18n";

// Mirrors IssueStatus in shared/contract.ts (T0). Swap for the import when T0 lands.
export type IssueStatus = "open" | "claimed" | "fixed_pending" | "confirmed" | "not_disputed" | "escalated";

const meta: Record<IssueStatus, { icon: LucideIcon; cls: string }> = {
  open: { icon: CircleDot, cls: "bg-alert-tint text-alert" },
  claimed: { icon: Handshake, cls: "bg-info-tint text-info" },
  fixed_pending: { icon: Clock3, cls: "bg-wait-tint text-wait" },
  confirmed: { icon: CircleCheck, cls: "bg-ok-tint text-ok" },
  not_disputed: { icon: CircleCheck, cls: "bg-paper text-ink-2 border border-rule" },
  escalated: { icon: Siren, cls: "bg-ink text-white" },
};

export function StatusPill({ status, className }: { status: IssueStatus; className?: string }) {
  const t = useT();
  const m = meta[status] ?? { icon: CircleAlert, cls: "" };
  const Icon = m.icon;
  return (
    <span className={cx("inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-sm font-semibold whitespace-nowrap", m.cls, className)}>
      <Icon aria-hidden className="size-4" />
      {t(`status.${status}`)}
    </span>
  );
}
