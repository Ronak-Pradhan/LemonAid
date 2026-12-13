import { CircleCheck, ExternalLink, TriangleAlert } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { Card } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import { inputClass, labelClass } from "../building/ui";

function Note({ tone, children }: { tone: "alert" | "wait" | "ok"; children: ReactNode }) {
  const box = { alert: "border-alert bg-alert-tint", wait: "border-wait bg-wait-tint", ok: "border-ok bg-ok-tint" }[tone];
  const icon = { alert: "text-alert", wait: "text-wait", ok: "text-ok" }[tone];
  const Icon = tone === "ok" ? CircleCheck : TriangleAlert;
  return (
    <p role="status" className={`flex gap-2 rounded-[var(--radius-control)] border-l-4 p-3 ${box}`}>
      <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${icon}`} />
      <span>{children}</span>
    </p>
  );
}

const SOURCES = [
  { href: "https://www.nyc.gov/site/dca/about/FAQ-Broker-Fees.page", key: "newc.src.broker" },
  { href: "https://ag.ny.gov/resources/individuals/tenants-homeowners/tenants", key: "newc.src.ag" },
];

/** Two money rules newcomers often miss. Standalone at /newcomer, embedded under the building history. */
export default function NewcomerTraps({ embedded = false }: { embedded?: boolean }) {
  const { t } = useLang();
  const id = useId();
  const [rent, setRent] = useState("");
  const [deposit, setDeposit] = useState("");
  const [brokerFee, setBrokerFee] = useState("");

  const overDeposit = Number(rent) > 0 && Number(deposit) > Number(rent);
  const depositOk = Number(rent) > 0 && deposit !== "" && Number(deposit) >= 0 && !overDeposit;

  const body = (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={labelClass}>
          {t("newc.rent")}
          <input className={inputClass} type="number" min="0" inputMode="decimal" value={rent} onChange={(e) => setRent(e.target.value)} />
        </label>
        <label className={labelClass}>
          {t("newc.deposit")}
          <input className={inputClass} type="number" min="0" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
        </label>
      </div>
      {overDeposit && <Note tone="alert">{t("newc.deposit.over")}</Note>}
      {depositOk && <Note tone="ok">{t("newc.deposit.ok")}</Note>}
      <label className={labelClass}>
        {t("newc.broker")}
        <select className={`${inputClass} pr-10`} value={brokerFee} onChange={(e) => setBrokerFee(e.target.value)}>
          <option value="">{t("newc.broker.choose")}</option>
          <option value="landlord">{t("newc.broker.landlord")}</option>
          <option value="me">{t("newc.broker.me")}</option>
          <option value="no">{t("newc.broker.no")}</option>
        </select>
      </label>
      {brokerFee === "landlord" && <Note tone="alert">{t("newc.broker.landlordNote")}</Note>}
      {brokerFee === "me" && <Note tone="wait">{t("newc.broker.meNote")}</Note>}
      <div className="text-ink-2">
        <p>{t("newc.sources")}</p>
        <ul className="flex flex-wrap gap-x-5">
          {SOURCES.map((s) => (
            <li key={s.href}>
              <a className="inline-block py-2.5 font-semibold text-info underline underline-offset-4" target="_blank" rel="noreferrer" href={s.href}>
                {t(s.key)} <ExternalLink aria-hidden className="inline size-4 align-[-2px]" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );

  if (embedded) {
    return (
      <Card as="section" aria-labelledby={id} className="max-w-3xl">
        <h2 id={id} className="text-2xl font-bold">
          {t("newc.title")}
        </h2>
        <p className="mt-1 mb-4 text-ink-2">{t("newc.lede")}</p>
        {body}
      </Card>
    );
  }
  return (
    <div className="max-w-3xl space-y-5">
      <header>
        <h1 className="text-4xl font-extrabold">{t("newc.title")}</h1>
        <p className="mt-2 text-lg text-ink-2">{t("newc.lede")}</p>
      </header>
      <Card>{body}</Card>
    </div>
  );
}
