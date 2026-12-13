import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { CATEGORIES } from "@shared/contract";
import { useLang } from "../../lib/i18n.tsx";
import { Button, Card } from "../../components/ui/index.ts";
import { ApiFailure, api } from "../../lib/api.ts";
import { canSubmit, officialUrl, type FilingResponse, type NYC311Details, type NYC311Filing } from "./runState.ts";
import { useEscalateT } from "./strings.ts";

const fields = ["address", "unit", "borough", "zip", "problem", "description", "contactName", "phone", "email"] as const;

export function EscalateScreen() {
  const { id = "" } = useParams();
  return <ComplaintReview key={id} id={id} />;
}

function ComplaintReview({ id }: { id: string }) {
  const t = useEscalateT();
  const { t: tr } = useLang();
  const [data, setData] = useState<FilingResponse | null>(null);
  const [details, setDetails] = useState<NYC311Details | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const sending = useRef(false);
  const path = `/api/issues/${encodeURIComponent(id)}/escalate`;

  useEffect(() => {
    let active = true;
    api<FilingResponse>(path).then(result => {
      if (active) { setData(result); setDetails(result.details); }
    }).catch(() => { if (active) setError("load"); });
    return () => { active = false; };
  }, [path]);

  useEffect(() => {
    if (data?.filing?.state !== "submitting" && !uncertain) return;
    let active = true;
    const timer = setInterval(() => {
      api<FilingResponse>(path).then(result => {
        if (active) {
          setData(result);
          if (result.filing && result.filing.state !== "ready") setUncertain(false);
        }
      }).catch(() => { /* Keep the last known state and continue read-only polling. */ });
    }, 2500);
    return () => { active = false; clearInterval(timer); };
  }, [path, data?.filing?.state, uncertain]);

  const submit = async () => {
    if (!data || !details || sending.current || uncertain || !canSubmit(data.filing)) return;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const filing = await api<NYC311Filing>(path, { method: "POST", json: { consent: true, details } });
      setData(previous => previous ? { ...previous, filing } : previous);
    } catch (failure) {
      if (failure instanceof ApiFailure && failure.status === 400) {
        setError(failure.message);
        return;
      }
      // A lost response can follow an accepted submission. Only GET may reconcile it.
      setUncertain(true);
      setError(t("filing.unknown"));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  };

  const state = uncertain ? "unknown" : data?.filing?.state ?? "ready";
  const locked = busy || uncertain || !canSubmit(data?.filing ?? null);
  const number = data?.filing?.confirmationNumber;
  const confirmed = state === "submitted" && Boolean(number?.trim());
  return <div className="mx-auto max-w-2xl space-y-5">
    <Link to={`/issue/${encodeURIComponent(id)}`} className="inline-flex min-h-11 items-center underline">{t("back")}</Link>
    <h1 className="text-3xl font-bold">{t("title")}</h1>
    {error && <p role="alert" className="text-alert">{error === "load" ? t("filing.loadFailed") : error}</p>}
    {!details || !data ? <p role="status">{error ? t("filing.reload") : t("run.loading")}</p> : <>
      <Card title={t("filing.review")}>
        <p className="mb-4">{t("filing.reviewHelp")}</p>
        {data.mode === "demo" && <p className="mb-4 font-bold">{t("filing.demo")}</p>}
        <form className="space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
          <fieldset disabled={locked} className="grid gap-4">
            {fields.map(field => <label key={field} className="grid gap-1 font-semibold">
              {t(`filing.${field}`)}
              {field === "borough" ? <select required value={details.borough} onChange={event => setDetails({ ...details, borough: event.target.value })} className="min-h-12 rounded-md border border-rule bg-sheet px-3"><option value="">{t("filing.borough")}</option>{["Manhattan", "Brooklyn", "Queens", "Bronx", "Staten Island"].map(borough => <option key={borough} value={borough}>{borough}</option>)}</select> : field === "description" ? <textarea required rows={5} maxLength={4000} value={details[field]} onChange={event => setDetails({ ...details, [field]: event.target.value })} className="rounded-md border border-rule bg-sheet p-3" /> :
                <input required={field !== "email"} type={field === "email" ? "email" : field === "phone" ? "tel" : "text"} autoComplete={field === "contactName" ? "name" : field === "email" ? "email" : field === "phone" ? "tel" : "off"} pattern={field === "zip" ? "[0-9]{5}" : undefined} maxLength={field === "zip" ? 5 : 250} value={details[field] ?? ""} onChange={event => setDetails({ ...details, [field]: event.target.value })} className="min-h-12 rounded-md border border-rule bg-sheet px-3" />}
            </label>)}
            <label className="grid gap-1 font-semibold">{t("filing.category")}
              <select value={details.category} onChange={event => setDetails({ ...details, category: event.target.value as NYC311Details["category"] })} className="min-h-12 rounded-md border border-rule bg-sheet px-3">
                {CATEGORIES.map(category => <option key={category} value={category}>{tr(`cat.${category}`)}</option>)}
              </select>
            </label>
          </fieldset>
          {canSubmit(data.filing) && !uncertain && <>
            <p className="text-sm text-ink-2">{t("filing.authorize")}</p>
            <Button type="submit" loading={busy} disabled={locked || (!data.enabled && data.mode === "live")} block>{t(data.mode === "demo" ? "filing.demoSubmit" : "filing.submit")}</Button>
          </>}
        </form>
      </Card>
      <div role="status" aria-live="polite">
        {state === "submitting" && <p>{t("filing.submitting")}</p>}
        {confirmed && <Card tone="ok" title={t("filing.submitted")}><p>{t("filing.number")} {number}</p>{data.filing?.submittedAt && <p>{new Date(data.filing.submittedAt).toLocaleString()}</p>}<a className="inline-flex min-h-11 items-center underline" href="https://portal.311.nyc.gov/check-status/" target="_blank" rel="noreferrer">{t("filing.check")}</a></Card>}
        {(state === "unknown" || (state === "submitted" && !confirmed)) && <p>{t("filing.unknown")}</p>}
        {state === "failed" && <p>{t("filing.failed")}</p>}
        {state === "demo" && <p className="font-semibold">{t("filing.demo")}</p>}
        {!data.enabled && data.mode === "live" && <p>{t("filing.disabled")}</p>}
      </div>
      <a href={officialUrl(data.manualUrl, details.category)} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center underline">{t("direct.open")}</a>
    </>}
  </div>;
}
