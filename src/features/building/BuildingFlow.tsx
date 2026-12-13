import { Search, TriangleAlert } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import type { BuildingResponse } from "../../../shared/contract.ts";
import { Button, SkeletonLines } from "../../components/ui/index.ts";
import { useLang } from "../../lib/i18n.tsx";
import NewcomerTraps from "../newcomer/NewcomerTraps";
import BuildingRecord from "./BuildingRecord";
import { ApiFailure } from "../../lib/api.ts";
import { api } from "./ui";

export default function BuildingFlow({ initialAddress }: { initialAddress: string }) {
  const { t } = useLang();
  const [params, setParams] = useSearchParams();
  const start = initialAddress || params.get("address") || "";
  const [address, setAddress] = useState(start);
  const [query, setQuery] = useState(start);
  const [data, setData] = useState<BuildingResponse | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const latest = useRef(0);

  const search = useCallback(async (value: string) => {
    const request = ++latest.current;
    setQuery(value);
    setBusy(true);
    setError("");
    setData(null);
    try {
      const result = await api<BuildingResponse>(`/api/building?address=${encodeURIComponent(value)}`, { cache: "no-store" });
      if (request === latest.current) setData(result);
    } catch (err) {
      const notFound = err instanceof ApiFailure && err.status < 500;
      if (request === latest.current) setError(t(notFound ? "bld.notFound" : "bld.error"));
    } finally {
      if (request === latest.current) setBusy(false);
    }
  }, [t]);

  // Deep link: /building?address=... runs on open.
  useEffect(() => {
    if (!start) return;
    const timer = setTimeout(() => search(start), 0);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const value = address.trim();
    if (!value) return;
    setParams({ address: value }, { replace: true });
    void search(value);
  };

  return (
    <div className="space-y-8">
      <header className="max-w-3xl">
        <h1 className="text-4xl font-extrabold">{t("bld.title")}</h1>
        <p className="mt-2 text-lg text-ink-2">{t("bld.lede")}</p>
      </header>

      <form onSubmit={submit} role="search" className="flex max-w-3xl flex-col gap-3 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">{t("bld.input")}</span>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder={t("bld.placeholder")}
            autoComplete="street-address"
            className="block min-h-14 w-full rounded-[var(--radius-control)] border-2 border-ink bg-sheet px-4 text-lg placeholder:text-ink-2/70"
          />
        </label>
        <Button type="submit" size="lg" icon={<Search aria-hidden className="size-5" />} loading={busy} disabled={!address.trim()}>
          {busy ? t("bld.checking") : t("bld.check")}
        </Button>
      </form>

      <div aria-live="polite">
        {busy && (
          <div className="max-w-3xl space-y-3">
            <p className="font-semibold">{t("bld.loading")}</p>
            <SkeletonLines lines={6} label={t("bld.checking")} />
          </div>
        )}

        {error && (
          <div role="alert" className="flex max-w-3xl gap-3 rounded-[var(--radius-control)] border-2 border-alert bg-alert-tint p-4">
            <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-alert" />
            <div className="space-y-3">
              <p>{error}</p>
              <Button variant="secondary" onClick={() => search(query)}>
                {t("bld.retry")}
              </Button>
            </div>
          </div>
        )}

        {data && <BuildingRecord data={data} />}
      </div>

      <NewcomerTraps embedded />
    </div>
  );
}
