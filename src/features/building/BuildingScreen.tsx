import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Search, TriangleAlert, Wallet } from "lucide-react";
import type { BuildingResponse } from "@shared/contract";
import { Button, Card, Skeleton } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { BuildingRecord } from "./BuildingRecord.tsx";
import { useT9 } from "./strings.ts";

const field = "mt-1 block min-h-12 w-full rounded-[var(--radius-control)] border-2 border-rule-strong bg-sheet px-3 text-base text-ink placeholder:text-ink-2/70 focus:border-ink";

function RecordSkeleton({ label }: { label: string }) {
  return (
    <div className="grid gap-6 lg:grid-cols-[5fr_7fr] lg:gap-10" aria-busy>
      <div className="space-y-4">
        <Skeleton className="h-9 w-3/4" label={label} />
        <Skeleton className="h-56 w-full sm:h-64" />
      </div>
      <div className="space-y-4">
        <Skeleton className="h-16 w-1/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    </div>
  );
}

type State = { status: "idle" } | { status: "loading" } | { status: "error"; message: string } | { status: "done"; data: BuildingResponse };

/** /building?address=... : city records and tenant reports for one building (E4, E5). */
export function BuildingScreen() {
  const t9 = useT9();
  const [params, setParams] = useSearchParams();
  const query = params.get("address")?.trim() ?? "";
  const [address, setAddress] = useState(query);
  const [state, setState] = useState<State>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(0);

  useEffect(() => {
    if (!query) return;
    const request = ++latest.current;
    const ctl = new AbortController();
    // Loading state for a new query; the fetch below settles it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState({ status: "loading" });
    api<BuildingResponse>(`/api/building?address=${encodeURIComponent(query)}`, { signal: ctl.signal })
      .then((data) => request === latest.current && setState({ status: "done", data }))
      .catch((e: unknown) => {
        if (ctl.signal.aborted || request !== latest.current) return;
        setState({ status: "error", message: e instanceof Error ? e.message : "The search did not finish." });
      });
    return () => ctl.abort();
  }, [query, attempt]);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = address.trim();
    if (!value) return;
    if (value === query) setAttempt((n) => n + 1);
    else setParams({ address: value });
  };

  const busy = state.status === "loading";

  return (
    <div className="space-y-8">
      <header className="max-w-3xl space-y-3">
        <h1 className="text-4xl font-extrabold sm:text-5xl">{t9("b.title")}</h1>
        <p className="text-lg text-ink-2">{t9("b.lede")}</p>
      </header>

      <form role="search" onSubmit={submit} className="grid max-w-3xl gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
        <label className="block font-semibold">
          {t9("b.address")}
          <input className={field} placeholder={t9("b.address.ph")} autoComplete="street-address" value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <Button type="submit" size="lg" icon={<Search aria-hidden className="size-5" />} loading={busy} disabled={!address.trim()}>
          {busy ? t9("b.searching") : t9("b.search")}
        </Button>
      </form>

      <div aria-live="polite" className="space-y-4">
        {state.status === "loading" && (
          <>
            <p className="font-semibold">{t9("b.loading")}</p>
            <RecordSkeleton label={t9("b.searching")} />
          </>
        )}
        {state.status === "error" && (
          <Card tone="alert" className="max-w-3xl" role="alert">
            <div className="flex gap-3">
              <TriangleAlert aria-hidden className="mt-0.5 size-6 shrink-0 text-alert" />
              <div className="space-y-3">
                <p>
                  <strong>{state.message}</strong> {t9("b.error.hint")}
                </p>
                <Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}>
                  {t9("b.retry")}
                </Button>
              </div>
            </div>
          </Card>
        )}
        {state.status === "done" && <BuildingRecord data={state.data} />}
      </div>

      <Link
        to="/newcomer"
        className="flex max-w-3xl items-start gap-4 rounded-[var(--radius-surface)] border-2 border-ink bg-sheet p-5 transition-colors hover:bg-paper"
      >
        <Wallet aria-hidden className="mt-1 size-7 shrink-0" />
        <span className="grid gap-1">
          <span className="text-xl font-bold">{t9("b.costs.title")}</span>
          <span className="text-ink-2">{t9("b.costs.body")}</span>
          <span className="mt-1 font-semibold underline underline-offset-4">{t9("b.costs.cta")}</span>
        </span>
      </Link>
    </div>
  );
}
