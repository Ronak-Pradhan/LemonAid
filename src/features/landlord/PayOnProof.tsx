import { CircleCheck, CircleSlash, FlaskConical, LockKeyhole } from "lucide-react";
import type { PayOnProof } from "@shared/contract";
import { cx } from "../../components/ui/index.ts";
import { useLandlordT } from "./strings.ts";

/*
  Bilt P4: pay on proof (prototype of Bilt Checkout's planned authorize-and-capture).
  The landlord's payment to the pro is held at booking and released when the
  resident confirms or 72 hours pass undisputed. No money moves, and the repair
  status never waits on payment.
*/

/** The typed quote in dollars, or undefined if it is not a positive amount. */
export function parseQuote(raw: string): number | undefined {
  const n = Number(raw.replace(/[$,\s]/g, ""));
  return Number.isFinite(n) && n > 0 && n <= 25_000 ? Math.round(n * 100) / 100 : undefined;
}

export function formatUsd(amount: number, lang: string): string {
  return new Intl.NumberFormat(lang === "en" ? "en-US" : lang, { style: "currency", currency: "USD", maximumFractionDigits: amount % 1 ? 2 : 0 }).format(amount);
}

function Note() {
  const { t } = useLandlordT();
  return (
    <p className="flex items-start gap-1.5 text-sm text-ink-2">
      <FlaskConical aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>{t("pop.badge")}</span>
    </p>
  );
}

type OptionProps = {
  checked: boolean;
  onCheck: (v: boolean) => void;
  quote: string;
  onQuote: (v: string) => void;
  error: string;
  voided: boolean;
};

/** The opt-in shown above the pro list until a payment is held. */
export function PayOnProofOption({ checked, onCheck, quote, onQuote, error, voided }: OptionProps) {
  const { t } = useLandlordT();
  return (
    <div className="space-y-3 rounded-[var(--radius-control)] border border-dashed border-ink/40 bg-lemon-soft/50 p-3">
      {voided && (
        <p className="flex items-start gap-2 text-sm text-ink-2">
          <CircleSlash aria-hidden className="mt-0.5 size-4 shrink-0" /> {t("pop.voided")}
        </p>
      )}
      <label className="flex min-h-11 cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onCheck(e.target.checked)}
          className="mt-0.5 size-6 shrink-0 accent-[var(--color-ink)]"
        />
        <span>
          <span className="block font-semibold">{t("pop.title")}</span>
          <span className="block text-sm text-ink-2">{t("pop.sub")}</span>
        </span>
      </label>
      {checked && (
        <div className="pl-9">
          <label htmlFor="pop-amount" className="text-sm font-semibold">
            {t("pop.amount")}
          </label>
          <div className="relative mt-1 max-w-52">
            <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-2">
              $
            </span>
            <input
              id="pop-amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="240"
              value={quote}
              onChange={(e) => onQuote(e.target.value.replace(/[^\d.,]/g, ""))}
              aria-invalid={error ? true : undefined}
              aria-describedby="pop-amount-help"
              className={cx(
                "tabular block min-h-12 w-full rounded-[var(--radius-control)] border-2 bg-sheet pr-3 pl-7 text-base text-ink placeholder:text-ink-2/70 focus:border-ink",
                error ? "border-alert" : "border-rule-strong",
              )}
            />
          </div>
          <p id="pop-amount-help" className={cx("mt-1 text-sm", error ? "text-alert" : "text-ink-2")} role={error ? "alert" : undefined}>
            {error || t("pop.amountHelp")}
          </p>
        </div>
      )}
      <Note />
    </div>
  );
}

/** Where a held payment stands. The landlord and the pro see the amount; the resident never does. */
export function PayHold({ hold, labels }: { hold: PayOnProof; labels?: { held: string; released: string; voided: string } }) {
  const { lang, t } = useLandlordT();
  const l = labels ?? { held: t("pop.held"), released: t("pop.released"), voided: t("pop.voided") };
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
      <Note />
    </div>
  );
}
