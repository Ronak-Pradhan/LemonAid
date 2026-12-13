

import { CircleCheck, ExternalLink, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { inputClass, labelClass, panelClass } from "../building/ui";

function Note({ tone, children }: { tone: "high" | "medium" | "ok"; children: React.ReactNode }) {
  const [box, icon] = {
    high: ["border-high bg-high-wash", "text-high"],
    medium: ["border-medium bg-medium-wash", "text-medium"],
    ok: ["border-teal bg-teal-wash", "text-teal"],
  }[tone];
  const Icon = tone === "ok" ? CircleCheck : TriangleAlert;
  return (
    <p className={`flex gap-2 rounded-lg border-l-4 p-3 ${box}`}>
      <Icon aria-hidden className={`mt-0.5 size-5 shrink-0 ${icon}`} />
      <span>{children}</span>
    </p>
  );
}

const SOURCES = [
  { href: "https://www.nyc.gov/site/dca/about/FAQ-Broker-Fees.page", text: "NYC broker fee rules" },
  { href: "https://ag.ny.gov/resources/individuals/tenants-homeowners/tenants", text: "NY Attorney General: tenant rights" },
];

export default function NewcomerTraps() {
  const [rent, setRent] = useState("");
  const [deposit, setDeposit] = useState("");
  const [brokerFee, setBrokerFee] = useState("");

  const overDeposit = Number(rent) > 0 && Number(deposit) > Number(rent);
  const depositOk = Number(rent) > 0 && deposit !== "" && Number(deposit) >= 0 && !overDeposit;

  return (
    <section aria-labelledby="traps" className={`${panelClass} max-w-2xl space-y-4`}>
      <div>
        <h2 id="traps" className="text-xl font-bold">
          Check the costs before you sign
        </h2>
        <p className="text-muted">Two rules newcomers often don&apos;t know.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Monthly rent in dollars
          <input className={inputClass} type="number" min="0" inputMode="decimal" value={rent} onChange={(e) => setRent(e.target.value)} />
        </label>
        <label className={labelClass}>
          Security deposit asked
          <input className={inputClass} type="number" min="0" inputMode="decimal" value={deposit} onChange={(e) => setDeposit(e.target.value)} />
        </label>
      </div>
      {overDeposit && (
        <Note tone="high">
          This deposit is more than one month&apos;s rent. In New York, most residential deposits are limited to one month.
        </Note>
      )}
      {depositOk && <Note tone="ok">This deposit is within one month&apos;s rent.</Note>}
      <label className={labelClass}>
        Are you asked to pay a broker fee?
        <select className={inputClass} value={brokerFee} onChange={(e) => setBrokerFee(e.target.value)}>
          <option value="">Choose an answer</option>
          <option value="landlord">Yes, and the landlord hired the broker or listed through them</option>
          <option value="me">Yes, but I hired the broker myself</option>
          <option value="no">No</option>
        </select>
      </label>
      {brokerFee === "landlord" && (
        <Note tone="high">
          Under NYC&apos;s FARE Act, in effect since June 11, 2025, you should not pay a broker the landlord hired.
        </Note>
      )}
      {brokerFee === "me" && (
        <Note tone="medium">A fee can apply when you hired the broker. Get the amount in writing first.</Note>
      )}
      <div className="text-muted">
        <p>General information, not legal advice. Official sources:</p>
        <ul className="flex flex-wrap gap-x-5">
          {SOURCES.map((s) => (
            <li key={s.href}>
              <a className="inline-flex min-h-11 items-center gap-1 font-bold text-blue-800 underline underline-offset-4" target="_blank" rel="noreferrer" href={s.href}>
                {s.text} <ExternalLink aria-hidden className="size-4" />
              </a>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
