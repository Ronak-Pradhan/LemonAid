import { useMemo, useState, type ReactNode } from "react";
import { MapPin } from "lucide-react";
import { FlyoverMapLibre, hasWebGL } from "../../address/FlyoverMapLibre.tsx";
import type { Target } from "../../address/types.ts";
import type { Schedule } from "./playback.ts";
import type { RunTrace } from "./trace.ts";

const NONE: RunTrace["violations"] = [];

/**
 * The address screen's 3D flyover, driven by the trace: it takes off when the building
 * is matched and drops the nearby-violation dots when that step lands. Without WebGL it
 * shows a quiet paper street grid with the pin.
 */
export function MapPanel({ trace, sched, t, reduced, className, children, label = true }: {
  trace: RunTrace;
  sched: Schedule;
  t: number;
  reduced: boolean;
  className?: string;
  children?: ReactNode;
  label?: boolean;
}) {
  const [flat, setFlat] = useState(() => !hasWebGL());
  const matched = sched.steps.find((s) => s.id === "address");
  const nearby = sched.steps.find((s) => s.id === "nearby");
  const found = !!matched && t >= matched.tResult;
  const dots = !!nearby && t >= nearby.tResult;
  const target = useMemo<Target | null>(
    () => (found ? { lat: trace.building.lat, lon: trace.building.lon, label: trace.building.label, bbl: trace.building.bbl } : null),
    [found, trace],
  );
  return (
    <div className={`relative overflow-hidden rounded-[var(--radius-surface)] border border-rule bg-paper ${className ?? ""}`}>
      {flat ? (
        <FlatMap found={found} />
      ) : (
        <FlyoverMapLibre
          key={trace.id}
          target={target}
          violations={dots ? trace.violations : NONE}
          reducedMotion={reduced}
          onLanded={() => {}}
          onFail={() => setFlat(true)}
        />
      )}
      {label && found && (
        <p className="pointer-events-none absolute top-3 left-3 flex max-w-[calc(100%-4.5rem)] items-center gap-2 rounded-[var(--radius-control)] bg-sheet/95 px-3 py-1.5 font-semibold shadow-sm motion-safe:animate-[card-in_420ms_var(--ease-out)]">
          <MapPin aria-hidden className="size-4 shrink-0 text-brick" />
          <span className="truncate">{trace.building.label}</span>
        </p>
      )}
      {children}
    </div>
  );
}

function FlatMap({ found }: { found: boolean }) {
  return (
    <svg aria-hidden viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 h-full w-full">
      <rect width="400" height="300" fill="var(--color-paper)" />
      <g stroke="var(--color-rule)" strokeWidth="10">
        {[30, 95, 160, 225, 290].map((y) => <line key={y} x1="-20" x2="420" y1={y} y2={y - 40} />)}
        {[40, 130, 220, 310].map((x) => <line key={x} x1={x} x2={x + 30} y1="-20" y2="320" />)}
      </g>
      {found && (
        <g transform="translate(200 150)">
          <circle r="22" fill="var(--color-info)" opacity="0.15" />
          <rect x="-9" y="-9" width="18" height="18" rx="3" fill="var(--color-info)" />
        </g>
      )}
    </svg>
  );
}
