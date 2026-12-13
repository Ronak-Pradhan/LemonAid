import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router";
import { ChevronRight, CircleAlert, CircleCheck, CircleDot, MapPin } from "lucide-react";
import { Badge, Skeleton, cx } from "../../components/ui/index.ts";
import { api } from "../../lib/api.ts";
import { useT } from "../../lib/i18n.tsx";
import { hasWebGL } from "../address/FlyoverMapLibre.tsx";
import { ExploreMap } from "./ExploreMap.tsx";
import type { ExploreBuilding, ExploreKind, ExploreResponse } from "./types.ts";

/** Places renters ask about; names stay as New Yorkers say them. */
const AREAS = [
  { name: "Kensington", lat: 40.6395, lon: -73.9726 },
  { name: "Park Slope", lat: 40.671, lon: -73.9814 },
  { name: "Bed-Stuy", lat: 40.6872, lon: -73.9418 },
  { name: "Astoria", lat: 40.7644, lon: -73.9235 },
  { name: "Jackson Heights", lat: 40.7557, lon: -73.8831 },
  { name: "Flushing", lat: 40.7581, lon: -73.8303 },
  { name: "Harlem", lat: 40.8116, lon: -73.9465 },
  { name: "Washington Heights", lat: 40.8417, lon: -73.9394 },
];

const KIND: Record<ExploreKind, { Icon: typeof CircleCheck; cls: string; dot: string }> = {
  good: { Icon: CircleCheck, cls: "bg-ok-tint text-ok", dot: "bg-ok" },
  mixed: { Icon: CircleDot, cls: "bg-wait-tint text-wait", dot: "bg-wait" },
  bad: { Icon: CircleAlert, cls: "bg-alert-tint text-alert", dot: "bg-alert" },
};

type State = { state: "loading" } | { state: "error" } | { state: "ready"; data: ExploreResponse };

/*
  /explore: a renter thinking of moving picks a neighborhood (or taps the map) and
  sees nearby buildings sorted by how their owners handle problems the city found:
  owners who fix things first, then buildings with many problems still open.
  Each one opens the full address check.
*/
export function ExploreScreen() {
  const t = useT();
  const [area, setArea] = useState(AREAS[0].name);
  const [center, setCenter] = useState({ lat: AREAS[0].lat, lon: AREAS[0].lon });
  const [result, setResult] = useState<State>({ state: "loading" });
  const [selected, setSelected] = useState<string | null>(null);
  const [webgl] = useState(() => hasWebGL());

  useEffect(() => {
    let alive = true;
    api<ExploreResponse>(`/api/explore?lat=${center.lat.toFixed(5)}&lon=${center.lon.toFixed(5)}`).then(
      (data) => alive && setResult({ state: "ready", data }),
      () => alive && setResult({ state: "error" }),
    );
    return () => {
      alive = false;
    };
  }, [center]);

  const go = useCallback((lat: number, lon: number, name = "") => {
    setArea(name);
    setSelected(null);
    setResult({ state: "loading" });
    setCenter({ lat, lon });
  }, []);

  const pick = useCallback((bbl: string) => {
    setSelected(bbl);
    document.getElementById(`b-${bbl}`)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, []);

  const buildings = result.state === "ready" ? result.data.buildings : [];
  const groups = (["good", "bad", "mixed"] as const).map((k) => [k, buildings.filter((b) => b.kind === k)] as const).filter(([, list]) => list.length > 0);

  return (
    <div className="space-y-6 pb-20">
      <header className="max-w-3xl space-y-3">
        <h1 className="text-4xl font-bold text-balance sm:text-5xl">{t("ex.title")}</h1>
        <p className="text-lg text-ink-2">{t("ex.lede")}</p>
      </header>

      <div className="space-y-2">
        <p className="font-semibold">{t("ex.pick")}</p>
        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {AREAS.map((a) => (
            <button
              key={a.name}
              type="button"
              aria-pressed={area === a.name}
              onClick={() => go(a.lat, a.lon, a.name)}
              className={cx(
                "min-h-11 shrink-0 rounded-[var(--radius-pill)] border px-4 font-medium transition-colors duration-150",
                area === a.name ? "border-ink bg-ink text-white" : "border-rule-strong/60 bg-sheet hover:border-ink",
              )}
            >
              {a.name}
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start">
        <div className="space-y-2 lg:sticky lg:top-4">
          {webgl ? (
            <ExploreMap center={center} buildings={buildings} selected={selected} onPick={(lat, lon) => go(lat, lon)} onSelect={pick} label={t("ex.mapLabel")} />
          ) : null}
          <p className="flex items-center gap-2 text-sm text-ink-2">
            <MapPin aria-hidden className="size-4 shrink-0" /> {t("ex.tapHint")}
          </p>
          <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-2">
            {(["good", "mixed", "bad"] as const).map((k) => (
              <span key={k} className="inline-flex items-center gap-1.5">
                <span aria-hidden className={cx("size-3 rounded-full", KIND[k].dot)} /> {t(`ex.tag.${k}`)}
              </span>
            ))}
          </p>
        </div>

        <section aria-live="polite" className="space-y-5">
          {result.state === "loading" && (
            <div className="space-y-3" aria-busy>
              <p className="text-ink-2">{t("ex.loading")}</p>
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-20 w-full" />
              ))}
            </div>
          )}
          {result.state === "error" && <p className="rounded-[var(--radius-control)] bg-alert-tint p-4 text-alert">{t("ex.error")}</p>}
          {result.state === "ready" && result.data.demo && <Badge kind="demo" />}
          {result.state === "ready" && buildings.length === 0 && <p className="rounded-[var(--radius-control)] bg-ok-tint p-4 text-ok">{t("ex.none")}</p>}
          {groups.map(([k, list]) => (
            <div key={k} className="space-y-2">
              <h2 className="text-xl font-bold">{t(`ex.group.${k}`)}</h2>
              <ul className="space-y-2">
                {list.map((b) => (
                  <li key={b.bbl} id={`b-${b.bbl}`}>
                    <BuildingRow b={b} selected={selected === b.bbl} onHover={() => setSelected(b.bbl)} demo={result.state === "ready" && result.data.demo} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {result.state === "ready" && <p className="text-sm text-ink-2">{t("ex.source")}</p>}
          <div className="space-y-2 rounded-[var(--radius-control)] border border-dashed border-ink/30 bg-lemon-soft/40 p-4">
            <Badge kind="prototype" />
            <p className="text-sm">{t("ex.bilt")}</p>
          </div>
        </section>
      </div>
    </div>
  );
}

function BuildingRow({ b, selected, onHover, demo }: { b: ExploreBuilding; selected: boolean; onHover: () => void; demo: boolean }) {
  const t = useT();
  const { Icon, cls } = KIND[b.kind];
  const fixed = b.total - b.open;
  const body = (
    <>
      <span className={cx("grid size-11 shrink-0 place-items-center rounded-full", cls)}>
        <Icon aria-hidden className="size-6" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-semibold break-words">
          <bdi>{b.address}</bdi>
        </span>
        <span className="block text-sm text-ink-2">
          {t("ex.fixed").replace("{fixed}", String(fixed)).replace("{total}", String(b.total))}
          {b.open > 0 && <> · {t("ex.open").replace("{open}", String(b.open))}</>}
        </span>
      </span>
    </>
  );
  const cardCls = cx(
    "flex items-center gap-3 rounded-[var(--radius-control)] border bg-sheet p-3 transition-colors duration-150",
    selected ? "border-ink shadow-card" : "border-rule/80 hover:border-ink/40",
  );
  // Demo buildings have no real address to check.
  if (demo) return <div className={cardCls} onMouseEnter={onHover}>{body}</div>;
  return (
    <Link to={`/address?q=${encodeURIComponent(b.address)}`} className={cardCls} onMouseEnter={onHover} onFocus={onHover}>
      {body}
      <span className="sr-only">{t("ex.check")}</span>
      <ChevronRight aria-hidden className="size-5 shrink-0 text-ink-2 rtl:rotate-180" />
    </Link>
  );
}
