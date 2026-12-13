import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router";
import { MapPin, Search, TriangleAlert } from "lucide-react";
import { Button } from "../../components/ui/index.ts";
import { ApiFailure, api } from "../../lib/api.ts";
import { useLang } from "../../lib/i18n.tsx";
import { CityRecordsCard, QuotesCard, RentCard, RepairSpeedCard, ScamCard } from "./cards/AddressCards.tsx";
import { LiveFeed, ResultTiles, RunList } from "./feed/LiveFeed.tsx";
import { EMPTY_FEED, NO_PACE, applyEvent, livePace, codeOf, landingsOf, replayEvents, settleTime, type FeedState } from "./feed/model.ts";
import { Flyover3D, GOOGLE_KEY } from "./Flyover3D.tsx";
import { DOT_STOPS, FlyoverMapLibre, hasWebGL } from "./FlyoverMapLibre.tsx";
import { prettyAddress } from "./format.ts";
import { looksLikeUrl } from "./geocode.ts";
import { useReducedMotion } from "./useReducedMotion.ts";
import type { AddressReport, Target } from "./types.ts";

const CARDS = [RepairSpeedCard, ScamCard, CityRecordsCard, RentCard, QuotesCard];
const EXAMPLE = "260 Ocean Parkway, Brooklyn";
/** Stable empty list, so the map does not reset its dots on every render. */
const NO_DOTS: AddressReport["nearbyViolations"] = [];
/** The feed holds its last frame this long after the final chip lands, then the full cards take over. */
const SETTLE_PAUSE_MS = 900;

type Renderer = "google" | "maplibre" | "flat";

export function AddressScreen() {
  const { t, lang } = useLang();
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const [target, setTarget] = useState<Target | null>(null);
  const [report, setReport] = useState<AddressReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [landed, setLanded] = useState(false);
  const [feed, setFeed] = useState<FeedState>(EMPTY_FEED);
  const [runStart, setRunStart] = useState(0);
  const [running, setRunning] = useState("");
  const [settled, setSettled] = useState(false);
  const [dots, setDots] = useState(NO_DOTS);
  const mapBox = useRef<HTMLDivElement>(null);
  const [renderer, setRenderer] = useState<Renderer>(() => (!hasWebGL() ? "flat" : GOOGLE_KEY ? "google" : "maplibre"));
  const reduced = useReducedMotion();
  const run = useRef<AbortController | null>(null);

  const check = useCallback(async (query: string) => {
    const text = query.trim();
    if (!text) return;
    run.current?.abort();
    const ctl = new AbortController();
    run.current = ctl;
    const start = performance.now();
    setLoading(true);
    setError("");
    setReport(null);
    setTarget(null);
    setDots(NO_DOTS);
    setLanded(false);
    setSettled(false);
    setFeed(EMPTY_FEED);
    setRunStart(start);
    setRunning(text);
    // Phone: bring the map into view; the newest step rides on it.
    if (matchMedia("(max-width: 1023px)").matches) mapBox.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });

    try {
      // While the request runs the feed says it is starting; the real runLog then plays through it.
      const r = await api<AddressReport>(`/api/address?q=${encodeURIComponent(text)}`, { signal: ctl.signal });
      if (ctl.signal.aborted) return;
      const at = performance.now() - start;
      const pace = reduced ? NO_PACE : livePace(r.runLog.length);
      setFeed(replayEvents(r).reduce((f, e) => applyEvent(f, e, at, pace), EMPTY_FEED));
      if (ctl.signal.aborted) return;
      setReport(r);
    } catch (err) {
      if (ctl.signal.aborted) return;
      if (err instanceof ApiFailure && err.status === 422 && looksLikeUrl(text)) {
        setError(t("addr.listingUnread"));
      } else if (err instanceof ApiFailure && (err.status === 404 || err.status === 400)) {
        setError(t("addr.notFound"));
      } else {
        setError(err instanceof Error ? err.message : t("addr.notFound"));
      }
    } finally {
      if (!ctl.signal.aborted) setLoading(false);
    }
  }, [t, reduced]);

  // The map flies when the address step lands, and the dots drop when the nearby step lands.
  useEffect(() => {
    const address = feed.items.find((i) => codeOf(i) === "address" && i.reveal !== undefined && i.detail?.lat !== undefined);
    const nearby = feed.items.find((i) => codeOf(i) === "nearby" && i.reveal !== undefined && i.detail?.points?.length);
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (time: number, fn: () => void) => timers.push(setTimeout(fn, Math.max(0, time - (performance.now() - runStart))));
    if (address && !target) {
      const d = address.detail!;
      at(address.reveal!, () => setTarget({ lat: d.lat!, lon: d.lon!, label: d.address ?? "", bbl: d.bbl, borough: d.borough }));
    }
    if (nearby && dots === NO_DOTS) at(nearby.reveal!, () => setDots(nearby.detail!.points!));
    return () => timers.forEach(clearTimeout);
  }, [feed, runStart, target, dots]);

  // Once the report is in and the last chip has landed, the full cards replace the feed.
  useEffect(() => {
    if (!report || settled) return;
    if (feed.items.some((i) => i.reveal === undefined)) return;
    const end = reduced ? 0 : settleTime(feed.items, landingsOf(t, lang, feed.items)) + SETTLE_PAUSE_MS;
    const id = setTimeout(() => {
      setSettled(true);
      // A report without an address step (old server) still flies the map.
      setTarget((cur) => cur ?? { lat: report.building.lat, lon: report.building.lon, label: report.building.address, bbl: report.building.bbl });
      setDots((cur) => (cur === NO_DOTS ? report.nearbyViolations : cur));
    }, Math.max(0, end - (performance.now() - runStart)));
    return () => clearTimeout(id);
  }, [report, settled, feed, reduced, runStart, t, lang]);

  // Deep link: /address?q=... runs on open (used for the video).
  useEffect(() => {
    const initial = params.get("q");
    if (initial) void Promise.resolve().then(() => check(initial));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The dots are on the 3D maps only; the legend shows once they have dropped in.
  const legend = dots.length > 0 && renderer !== "flat" && landed;
  const live = !settled && !error && feed.items.length + (loading ? 1 : 0) > 0;
  const feedProps = { feed, runStart, live, complete: !!report, query: running, reduced };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setParams(q.trim() ? { q: q.trim() } : {}, { replace: true });
    void check(q);
  };

  const flyover = {
    target,
    violations: dots,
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
            className="block min-h-14 w-full rounded-[var(--radius-control)] border-2 border-ink bg-sheet px-4 text-lg placeholder:text-ink-2/70"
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
        {/* Sticky from 1024px: the map stays in view while the cards column scrolls past it. */}
        <div ref={mapBox} data-card="map" className="relative h-[52dvh] min-h-80 scroll-mt-3 overflow-hidden rounded-[var(--radius-surface)] border border-rule bg-paper lg:sticky lg:top-6 lg:h-[calc(100dvh-8rem)] lg:max-h-[720px]">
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
              <p className="flex max-w-full items-start gap-2 rounded-[var(--radius-control)] bg-sheet/95 px-3 py-2 font-semibold shadow-sm">
                <MapPin aria-hidden className="mt-0.5 size-5 shrink-0" /> <span className="min-w-0 break-words">{prettyAddress(target.label)}</span>
              </p>
              {legend && <MapLegend sized={renderer === "maplibre"} className="hidden rounded-[var(--radius-control)] bg-sheet/95 px-3 py-2 shadow-sm motion-safe:animate-[card-in_420ms_var(--ease-out)] sm:grid" />}
            </div>
          )}
          {/* Phone: the newest step on a sheet over the map. */}
          {live && (
            <div className="absolute inset-x-2 bottom-2 lg:hidden">
              <LiveFeed {...feedProps} compact />
            </div>
          )}
        </div>
        {legend && <MapLegend sized={renderer === "maplibre"} className="-mt-2 grid text-ink-2 sm:hidden" />}

        <section aria-live="polite" aria-label={t("addr.results")} className="space-y-4">
          {/* Laptop: the feed runs beside the map, the result tiles under it. */}
          {(live || (error && feed.items.length > 0)) && (
            <div className="hidden h-[380px] lg:block">
              <LiveFeed {...feedProps} live={live} />
            </div>
          )}
          {live && <ResultTiles feed={feed} runStart={runStart} live={live} reduced={reduced} />}
          {/* When the run settles the feed folds into "How we checked" in its place, and the full cards fade in where the tiles were. */}
          {report && settled && <RunList items={feed.items} query={running} />}
          {report && settled &&
            CARDS.map((C, i) => (
              <div key={i} className="motion-safe:animate-[card-in_420ms_var(--ease-out)]">
                <C r={report} />
              </div>
            ))}
          {!target && !loading && (
            <p className="rounded-[var(--radius-surface)] border border-dashed border-rule-strong p-5 text-ink-2">{t("addr.empty")}</p>
          )}
        </section>
      </div>
    </div>
  );
}

/** Explains the map marks: the searched building in lemon, and brick dots sized by open violations. */
function MapLegend({ sized, className }: { sized: boolean; className: string }) {
  const { t } = useLang();
  const dot = (px: number) => (
    <span aria-hidden className="block shrink-0 rounded-full border-2 border-sheet bg-brick shadow-sm" style={{ width: px * 2, height: px * 2 }} />
  );
  // Swatches sit in one fixed column so both labels start on the same line.
  const swatch = "flex w-14 shrink-0 items-center";
  return (
    <div className={`gap-1.5 text-sm ${className}`}>
      {sized && (
        <p className="flex items-center gap-2">
          <span className={`${swatch} justify-center`}>
            <span aria-hidden className="size-4 rounded-[3px] border-2 border-ink bg-lemon" />
          </span>
          {t("addr.legend.target")}
        </p>
      )}
      <p className="flex items-center gap-2">
        <span className={`${swatch} ${sized ? "justify-between" : "justify-center"}`}>
          {sized ? (
            // The map's own size stops for 1, 5 and 15 open violations.
            DOT_STOPS.slice(0, 3).map(([open, px]) => <span key={open}>{dot(px)}</span>)
          ) : (
            dot(6)
          )}
        </span>
        <span>
          {t("addr.legend")}
          {sized && <span className="block text-ink-2">{t("addr.legend.size")}</span>}
        </span>
      </p>
    </div>
  );
}
