import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { MapPin, Search, TriangleAlert } from "lucide-react";
import { Badge, Button, SkeletonLines } from "../../components/ui/index.ts";
import { ApiFailure, api } from "../../lib/api.ts";
import { useLang } from "../../lib/i18n.tsx";
import { CityRecordsCard, QuotesCard, RentCard, RepairSpeedCard, RunLog, ScamCard } from "./cards/AddressCards.tsx";
import { demoReport } from "./demo.ts";
import { Flyover3D, GOOGLE_KEY } from "./Flyover3D.tsx";
import { FlyoverMapLibre, hasWebGL } from "./FlyoverMapLibre.tsx";
import { geocode, looksLikeUrl } from "./geocode.ts";
import type { AddressReport, Target } from "./types.ts";

const CARDS = [RepairSpeedCard, ScamCard, CityRecordsCard, RentCard, QuotesCard];
const CARD_GAP_MS = 650;
const EXAMPLE = "260 Ocean Parkway, Brooklyn";

type Renderer = "google" | "maplibre" | "flat";

function useReducedMotion() {
  const [reduced, setReduced] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}

export function AddressScreen() {
  const { t } = useLang();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [target, setTarget] = useState<Target | null>(null);
  const [report, setReport] = useState<AddressReport | null>(null);
  const [demo, setDemo] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [landed, setLanded] = useState(false);
  const [shown, setShown] = useState(0);
  const [renderer, setRenderer] = useState<Renderer>(() => (!hasWebGL() ? "flat" : GOOGLE_KEY ? "google" : "maplibre"));
  const reduced = useReducedMotion();
  const run = useRef<AbortController | null>(null);

  const check = useCallback(async (query: string) => {
    const text = query.trim();
    if (!text) return;
    run.current?.abort();
    const ctl = new AbortController();
    run.current = ctl;
    setLoading(true);
    setError("");
    setReport(null);
    setTarget(null);
    setDemo(false);
    setLanded(false);
    setShown(0);

    // Start the camera as soon as we know where the building is.
    const geo = looksLikeUrl(text) ? Promise.resolve(null) : geocode(text, ctl.signal).catch(() => null);
    void geo.then((g) => g && !ctl.signal.aborted && setTarget(g));

    try {
      const r = await api<AddressReport>(`/api/address?q=${encodeURIComponent(text)}`, { signal: ctl.signal });
      if (ctl.signal.aborted) return;
      setReport(r);
      setTarget((cur) => cur ?? { lat: r.building.lat, lon: r.building.lon, label: r.building.address, bbl: r.building.bbl });
    } catch (err) {
      if (ctl.signal.aborted) return;
      const g = await geo;
      if (err instanceof ApiFailure && err.status === 404 && g) {
        setDemo(true);
        setReport(demoReport(g));
      } else if (!g) {
        setError(t("addr.notFound"));
      } else {
        setError(err instanceof Error ? err.message : t("addr.notFound"));
      }
    } finally {
      if (!ctl.signal.aborted) setLoading(false);
    }
  }, [t]);

  // Deep link: /address?q=... runs on open (used for the video).
  useEffect(() => {
    const initial = params.get("q");
    if (initial) void Promise.resolve().then(() => check(initial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cards slide in one by one once the camera has landed (or right away for flat maps and reduced motion).
  const go = !!report;
  useEffect(() => {
    if (!go || reduced) return;
    let n = 0;
    const id = setInterval(() => {
      n += 1;
      setShown(n);
      if (n >= CARDS.length) clearInterval(id);
    }, CARD_GAP_MS);
    return () => clearInterval(id);
  }, [go, reduced]);

  const visible =
    go && (reduced || !landed || renderer === "flat")
      ? CARDS.length
      : shown;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setParams(q.trim() ? { q: q.trim() } : {}, { replace: true });
    void check(q);
  };

  const flyover = {
    target,
    violations: report?.nearbyViolations ?? [],
    reducedMotion: reduced,
    onLanded: () => setLanded(true),
    onFail: () => setRenderer((r) => (r === "google" ? "maplibre" : "flat")),
  };

  return (
    <div className="space-y-5">
      <header className="max-w-3xl">
        <h1 className="text-4xl font-extrabold">{t("addr.title")}</h1>
        <p className="mt-2 text-lg text-ink-2">{t("addr.lede")}</p>
      </header>

      <form onSubmit={submit} role="search" className="flex max-w-3xl flex-col gap-3 sm:flex-row">
        <label className="flex-1">
          <span className="sr-only">{t("addr.input")}</span>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("addr.placeholder")}
            autoComplete="street-address"
            className="block min-h-14 w-full rounded-full border border-rule shadow-[0_2px_6px_rgba(0,0,0,0.06),0_10px_30px_rgba(0,0,0,0.08)] bg-sheet px-5 text-lg placeholder:text-ink-2/70"
          />
        </label>
        <Button type="submit" size="lg" icon={<Search aria-hidden className="size-5" />} loading={loading} disabled={!q.trim()}>
          {t("addr.check")}
        </Button>
      </form>
      {!target && !loading && !error && (
        <p className="text-ink-2">
          {t("addr.try")}{" "}
          <button type="button" className="inline-flex min-h-11 items-center font-semibold text-ink underline underline-offset-4" onClick={() => { setQ(EXAMPLE); setParams({ q: EXAMPLE }, { replace: true }); void check(EXAMPLE); }}>
            {EXAMPLE}
          </button>
        </p>
      )}
      {error && (
        <p role="alert" className="flex max-w-3xl gap-2 rounded-[var(--radius-control)] border-2 border-alert bg-alert-tint p-4">
          <TriangleAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-alert" /> {error}
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
        <div className="relative h-[52dvh] min-h-80 overflow-hidden rounded-[var(--radius-surface)] border border-rule bg-[#dfe5ec] lg:sticky lg:top-6 lg:h-[calc(100dvh-8rem)] lg:max-h-[720px]">
          {renderer === "google" && <Flyover3D {...flyover} />}
          {renderer === "maplibre" && <FlyoverMapLibre {...flyover} />}
          {renderer === "flat" && target && (
            <iframe
              title={t("addr.mapTitle")}
              className="h-full w-full"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${target.lon - 0.004},${target.lat - 0.0025},${target.lon + 0.004},${target.lat + 0.0025}&layer=mapnik&marker=${target.lat},${target.lon}`}
            />
          )}
          {target && (
            <div className="pointer-events-none absolute top-3 right-14 left-3 flex flex-col items-start gap-2">
              <p className="flex max-w-full items-center gap-2 rounded-[var(--radius-control)] bg-sheet/95 px-3 py-2 font-semibold shadow-sm">
                <MapPin aria-hidden className="size-5 shrink-0" /> <span className="truncate">{target.label}</span>
              </p>
              {report && report.nearbyViolations.length > 0 && (
                <p className="hidden items-center gap-2 rounded-[var(--radius-control)] bg-sheet/95 px-3 py-1.5 text-sm shadow-sm sm:flex">
                  <span aria-hidden className="size-3 shrink-0 rounded-full bg-alert" /> {t("addr.legend")}
                </p>
              )}
            </div>
          )}
        </div>
        {report && report.nearbyViolations.length > 0 && (
          <p className="-mt-2 flex items-center gap-2 text-sm text-ink-2 sm:hidden">
            <span aria-hidden className="size-3 shrink-0 rounded-full bg-alert" /> {t("addr.legend")}
          </p>
        )}

        <section aria-live="polite" aria-label={t("addr.results")} className="space-y-4">
          {demo && (
            <p className="flex flex-wrap items-center gap-2 text-ink-2">
              <Badge kind="demo" /> {t("addr.demo")}
            </p>
          )}
          {loading && !report && <SkeletonLines lines={5} label={t("addr.loading")} />}
          {report &&
            CARDS.slice(0, visible).map((C, i) => (
              <div key={i} className="motion-safe:animate-[card-in_420ms_var(--ease-out)]">
                <C r={report} demo={demo} />
              </div>
            ))}
          {report && visible >= CARDS.length && <RunLog r={report} />}
          {!target && !loading && (
            <p className="rounded-[var(--radius-surface)] border border-dashed border-rule-strong p-5 text-ink-2">{t("addr.empty")}</p>
          )}
        </section>
      </div>
    </div>
  );
}
