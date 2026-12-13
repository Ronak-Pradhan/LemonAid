import { useState, type MouseEvent } from "react";
import { useT } from "../../lib/i18n.tsx";
import { INK_STREET } from "./inkStreet.ts";
import "./ink.css";

/*
  The home page street: a pen drawing engraved in brushed steel on a pearl plate.
  The plate tilts toward the pointer, a slow sheen crosses the metal, and windows
  light up lemon on hover. All motion stops under prefers-reduced-motion.
*/
export function InkStreet() {
  const t = useT();
  const [tilt, setTilt] = useState({ rx: 8, ry: 0 });
  const reduce = typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    if (reduce) return;
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    setTilt({ rx: 8 - py * 14, ry: px * 16 });
  };

  return (
    <div onMouseMove={onMove} onMouseLeave={() => setTilt({ rx: 8, ry: 0 })} className="ink-stage">
      <div className="ink-plate" style={{ transform: `rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)` }}>
        <svg
          viewBox="0 0 1280 300"
          width="100%"
          preserveAspectRatio="xMidYMax slice"
          fill="none"
          stroke="url(#ink-steel)"
          strokeLinecap="round"
          className="ink-svg h-[190px] w-full sm:h-auto"
          role="img"
          aria-label={t("home.street.label")}
        >
          <defs>
            <linearGradient id="ink-steel" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="1280" y2="300" spreadMethod="repeat">
              <stop offset="0" stopColor="#5d6167" />
              <stop offset=".35" stopColor="#9aa0a6" />
              <stop offset=".48" stopColor="#eef1f4" />
              <stop offset=".6" stopColor="#8c9298" />
              <stop offset="1" stopColor="#4f5358" />
              {!reduce && <animateTransform attributeName="gradientTransform" type="translate" values="-1280 0; 1280 0" dur="7s" repeatCount="indefinite" />}
            </linearGradient>
          </defs>
          <g dangerouslySetInnerHTML={{ __html: INK_STREET }} />
        </svg>
      </div>
      <p className="mt-3 text-center text-sm text-ink-2">{t("home.street.hint")}</p>
    </div>
  );
}
