import type { ReactNode } from "react";
import { CircleAlert, CircleCheck, CircleDot, Clock3, Handshake, Siren } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { cx } from "./cx";
import { useT } from "../../lib/i18n";

import type { IssueStatus } from "@shared/contract";

export type { IssueStatus };

const meta: Record<IssueStatus, { icon: LucideIcon; cls: string }> = {
  open: { icon: CircleDot, cls: "bg-alert-tint text-alert" },
  claimed: { icon: Handshake, cls: "bg-info-tint text-info" },
  fixed_pending: { icon: Clock3, cls: "bg-wait-tint text-wait" },
  confirmed: { icon: CircleCheck, cls: "bg-ok-tint text-ok" },
  not_disputed: { icon: CircleCheck, cls: "bg-paper text-ink-2 border border-rule" },
  escalated: { icon: Siren, cls: "bg-ink text-white ring-1 ring-white/40" },
};

/** `label` lets a screen word the status for its reader (the landlord sees "You claimed it"). */
export function StatusPill({ status, label, className }: { status: IssueStatus; label?: ReactNode; className?: string }) {
  const t = useT();
  const m = meta[status] ?? { icon: CircleAlert, cls: "" };
  const Icon = m.icon;
  return (
    <span className={cx("inline-flex min-h-8 items-center gap-1.5 rounded-[var(--radius-pill)] px-3 text-sm font-semibold whitespace-nowrap", m.cls, className)}>
      <Icon aria-hidden className="size-4" />
      {label ?? t(`status.${status}`)}
    </span>
  );
}
