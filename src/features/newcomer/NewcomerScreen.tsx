import { useId, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { Building2, CircleCheck, ExternalLink, TriangleAlert } from "lucide-react";
import { Card, cx } from "../../components/ui/index.ts";
import { useT9 } from "../building/strings.ts";

/*
  /newcomer: the newcomer cost check (E6), ported from LemonAid 1's NewcomerTraps.
  Two rules: the one-month deposit cap and the FARE Act broker fee rule.
*/

const field = "mt-1 block min-h-12 w-full rounded-[var(--radius-control)] border-2 border-rule-strong bg-sheet px-3 text-base text-ink placeholder:text-ink-2/70 focus:border-ink";

const SOURCES = [
  { href: "https://www.nyc.gov/site/dca/about/FAQ-Broker-Fees.page", key: "n.src.fare" },
  { href: "https://ag.ny.gov/resources/individuals/tenants-homeowners/tenants", key: "n.src.ag" },
] as const;

function Note({ tone, children }: { tone: "alert" | "wait" | "ok"; children: ReactNode }) {
  const Icon = tone === "ok" ? CircleCheck : TriangleAlert;
  return (
    <p
      role="status"
      className={cx(
        "flex gap-2 rounded-[var(--radius-control)] border-l-4 p-3",
        tone === "alert" && "border-alert bg-alert-tint",
        tone === "wait" && "border-wait bg-wait-tint",
        tone === "ok" && "border-ok bg-ok-tint",
      )}
    >
      <Icon aria-hidden className={cx("mt-0.5 size-5 shrink-0", tone === "alert" && "text-alert", tone === "wait" && "text-wait", tone === "ok" && "text-ok")} />
      <span>{children}</span>
    </p>
  );
}

const money = (v: string) => (v.trim() === "" ? NaN : Number(v));

export function NewcomerScreen() {
  const t9 = useT9();
  const id = useId();
  const [rent, setRent] = useState("");
  const [deposit, setDeposit] = useState("");
  const [brokerFee, setBrokerFee] = useState("");

  const r = money(rent);
  const d = money(deposit);
  const overDeposit = r > 0 && d > r;
  const depositOk = r > 0 && d >= 0 && !overDeposit;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-10">
      <div className="space-y-6">
        <header className="space-y-3">
          <h1 className="text-4xl font-extrabold sm:text-5xl">{t9("n.title")}</h1>
          <p className="text-lg text-ink-2">{t9("n.lede")}</p>
        </header>

        <Card className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block font-semibold" htmlFor={`${id}-rent`}>
              {t9("n.rent")}
              <input id={`${id}-rent`} className={cx(field, "tabular")} type="number" min="0" step="1" inputMode="decimal" value={rent} onChange={(e) => setRent(e.target.value)} />
            </label>
            <label className="block font-semibold" htmlFor={`${id}-deposit`}>
              {t9("n.deposit")}
              <input id={`${id}-deposit`} className={cx(field, "tabular")} type="number" min="0" step="1" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
            </label>
          </div>
          <div aria-live="polite">
            {overDeposit && <Note tone="alert">{t9("n.deposit.over")}</Note>}
            {depositOk && <Note tone="ok">{t9("n.deposit.ok")}</Note>}
          </div>

          <label className="block font-semibold" htmlFor={`${id}-broker`}>
            {t9("n.broker")}
            <select id={`${id}-broker`} className={field} value={brokerFee} onChange={(e) => setBrokerFee(e.target.value)}>
              <option value="">{t9("n.broker.choose")}</option>
              <option value="landlord">{t9("n.broker.landlord")}</option>
              <option value="me">{t9("n.broker.me")}</option>
              <option value="no">{t9("n.broker.no")}</option>
            </select>
          </label>
          <div aria-live="polite">
            {brokerFee === "landlord" && <Note tone="alert">{t9("n.broker.landlordNote")}</Note>}
            {brokerFee === "me" && <Note tone="wait">{t9("n.broker.meNote")}</Note>}
            {brokerFee === "no" && <Note tone="ok">{t9("n.broker.noNote")}</Note>}
          </div>

          <div className="border-t border-rule pt-4 text-ink-2">
            <p>{t9("n.notAdvice")}</p>
            <ul className="flex flex-wrap gap-x-5">
              {SOURCES.map((s) => (
                <li key={s.href}>
                  <a className="inline-flex min-h-11 items-center gap-1 font-semibold text-ink underline underline-offset-4" target="_blank" rel="noreferrer" href={s.href}>
                    {t9(s.key)} <ExternalLink aria-hidden className="size-4" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </Card>
      </div>

      <Link
        to="/building"
        className="flex items-start gap-4 rounded-[var(--radius-surface)] border-2 border-ink bg-sheet p-5 transition-colors hover:bg-paper lg:mt-[7.5rem]"
      >
        <Building2 aria-hidden className="mt-1 size-7 shrink-0" />
        <span className="grid gap-1">
          <span className="text-xl font-bold">{t9("n.building.title")}</span>
          <span className="text-ink-2">{t9("n.building.body")}</span>
          <span className="mt-1 font-semibold underline underline-offset-4">{t9("n.building.cta")}</span>
        </span>
      </Link>
    </div>
  );
}
