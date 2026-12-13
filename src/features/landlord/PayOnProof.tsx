import { CircleCheck, CircleSlash, LockKeyhole } from "lucide-react";
import type { PayOnProof } from "@shared/contract";
import { cx } from "../../components/ui/index.ts";
import { useLandlordT } from "./strings.ts";

/*
  Bilt P4: pay on proof (prototype of Bilt Checkout's planned authorize-and-capture).
  The landlord's payment to their pro is held at booking and released when the
  resident confirms or 72 hours pass undisputed. No money moves, and the repair
  status never waits on payment. The pro is a name on the booking, not an account.
  The prototype disclaimer sits once on the card around it (BookPro, or the
  closed-record card on the landlord screen).
*/

/** The typed quote in dollars, or undefined if it is not a positive amount. */
export function parseQuote(raw: string): number | undefined {
  const n = Number(raw.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 && n <= 25_000 ? Math.round(n * 100) / 100 : undefined;
}

export function formatUsd(amount: number, lang: string): string {
  return new Intl.NumberFormat(lang === "en" ? "en-US" : lang, { style: "currency", currency: "USD", maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount);
}

/** Where a held payment stands. The landlord sees the amount; the resident never does. */
export function PayHold({ hold }: { hold: PayOnProof }) {
  const { lang, t } = useLandlordT();
  const l = { held: t("pop.held"), released: t("pop.released"), voided: t("pop.voided") };
  const released = hold.state === "released";
  const voided = hold.state === "voided";
  const Icon = released ? CircleCheck : voided ? CircleSlash : LockKeyhole;
  return (
    <div
      role="status"
      className={cx(
        "space-y-2 rounded-[var(--radius-control)] p-3",
        released ? "bg-ok-tint" : voided ? "bg-paper" : "border border-dashed border-ink/40 bg-lemon-soft/50",
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <p className={cx("flex items-start gap-2 font-semibold", released && "text-ok")}>
          <Icon aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>{released ? l.released : voided ? l.voided : l.held}</span>
        </p>
        {hold.amountUsd !== undefined && !voided && (
          <p className="tabular text-xl font-bold">{formatUsd(hold.amountUsd, lang)}</p>
        )}
      </div>
      {!voided && <p className="text-sm text-ink-2">{t("pop.never")}</p>}
    </div>
  );
}
