/*
  Minimal NYC street-art backdrops for /report and /address. White and blue,
  drawn in SVG, fixed behind the page, decorative only (aria-hidden, no clicks).
  Art sits at the left and right edges so the centre column stays clean.
  Options while we choose: ?bg=tiles | spray | stickers | fire | marker
*/

export type StreetStyle = "tiles" | "spray" | "stickers" | "fire" | "marker";
export const STREET_STYLES: StreetStyle[] = ["tiles", "spray", "stickers", "fire", "marker"];

const BLUE = "#1d4ed8";
const SOFT = "#9cbcf5";

export function StreetBackdrop({ style }: { style: StreetStyle }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      {style === "tiles" && <Tiles />}
      {style === "spray" && <Spray />}
      {style === "stickers" && <Stickers />}
      {style === "fire" && <FireEscape />}
      {style === "marker" && <Marker />}
    </div>
  );
}

/** Subway station wall: white brick-bond tiles and one blue mosaic band along the bottom. */
function Tiles() {
  return (
    <>
      <svg className="absolute inset-0 size-full">
        <defs>
          <pattern id="sb-tile" width="56" height="28" patternUnits="userSpaceOnUse">
            <rect width="56" height="28" fill="#f8fafd" />
            <path d="M0 .5H56M0 14.5H56M.5 0V14M28.5 14V28" stroke="#d6e0f0" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#sb-tile)" />
      </svg>
      <svg className="absolute inset-x-0 bottom-0 h-[30px] w-full">
        <defs>
          <pattern id="sb-mosaic" width="16" height="16" patternUnits="userSpaceOnUse">
            <rect width="16" height="16" fill={BLUE} />
            <rect x="1" y="1" width="6" height="6" fill="#3b6fe0" />
            <rect x="9" y="9" width="6" height="6" fill="#3b6fe0" />
            <rect x="9" y="1" width="6" height="6" fill="#f8fafd" opacity=".9" />
          </pattern>
        </defs>
        <rect y="0" width="100%" height="3" fill={BLUE} opacity=".6" />
        <rect y="8" width="100%" height="16" fill="url(#sb-mosaic)" opacity=".85" />
      </svg>
    </>
  );
}

/** Spray paint: two soft blue clouds with drips, at the corners. */
function Spray() {
  const dots = (cx: number, cy: number, r: number, n: number, seed: number) => {
    let s = seed;
    const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
    return Array.from({ length: n }, (_, i) => {
      const a = rnd() * Math.PI * 2;
      const d = r * (0.6 + rnd() * 0.8);
      return <circle key={i} cx={cx + Math.cos(a) * d} cy={cy + Math.sin(a) * d} r={0.6 + rnd() * 1.8} fill={BLUE} opacity={0.15 + rnd() * 0.35} />;
    });
  };
  const drips = (x: number, y: number, list: [number, number][]) =>
    list.map(([dx, len], i) => (
      <g key={i}>
        <path d={`M${x + dx} ${y} V${y + len}`} stroke={BLUE} strokeWidth="5" strokeLinecap="round" opacity=".28" />
        <circle cx={x + dx} cy={y + len + 3} r="4.5" fill={BLUE} opacity=".3" />
      </g>
    ));
  return (
    <>
      <svg className="absolute -top-10 -right-16 h-[460px] w-[460px]" viewBox="0 0 460 460">
        <defs>
          <filter id="sb-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="22" /></filter>
        </defs>
        <circle cx="270" cy="170" r="120" fill={BLUE} opacity=".16" filter="url(#sb-blur)" />
        <circle cx="300" cy="150" r="70" fill={BLUE} opacity=".14" filter="url(#sb-blur)" />
        {dots(270, 170, 150, 160, 7)}
        {drips(200, 240, [[0, 120], [34, 70], [70, 170], [112, 90]])}
      </svg>
      <svg className="absolute -bottom-12 -left-20 h-[380px] w-[380px]" viewBox="0 0 380 380">
        <circle cx="150" cy="220" r="100" fill={SOFT} opacity=".3" filter="url(#sb-blur)" />
        {dots(150, 220, 120, 110, 19)}
      </svg>
    </>
  );
}

/** Wheatpaste and stickers: a few tilted paper shapes with tape at the edges. */
function Stickers() {
  const tape = (x: number, y: number, r: number) => <rect x={x} y={y} width="44" height="14" fill="#e4ebfc" opacity=".9" transform={`rotate(${r} ${x + 22} ${y + 7})`} />;
  return (
    <>
      <svg className="absolute top-24 -left-6 h-[620px] w-[240px]" viewBox="0 0 240 620">
        <g transform="rotate(-8 110 120)">
          <rect x="30" y="50" width="160" height="150" rx="6" fill="#fff" stroke={BLUE} strokeWidth="2" />
          <path d="M70 150 l30 -50 l30 50 z" fill="none" stroke={BLUE} strokeWidth="2" />
          <circle cx="140" cy="95" r="12" fill={BLUE} opacity=".85" />
          {tape(88, 40, -4)}
        </g>
        <g transform="rotate(10 120 380)">
          <circle cx="120" cy="380" r="62" fill={BLUE} />
          <path d="M92 380 l20 20 l38 -42" fill="none" stroke="#fff" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
        </g>
        <g transform="rotate(-5 110 540)">
          <rect x="40" y="500" width="150" height="70" rx="35" fill="#fff" stroke={BLUE} strokeWidth="2" strokeDasharray="6 6" />
          <path d="M70 535 h90 M145 522 l15 13 l-15 13" fill="none" stroke={BLUE} strokeWidth="3" strokeLinecap="round" />
        </g>
      </svg>
      <svg className="absolute top-40 -right-4 h-[560px] w-[230px]" viewBox="0 0 230 560">
        <g transform="rotate(7 120 110)">
          <rect x="40" y="40" width="150" height="150" fill="#e4ebfc" />
          <path d="M115 70 l14 30 l33 4 l-24 22 l7 33 l-30 -17 l-30 17 l7 -33 l-24 -22 l33 -4 z" fill="none" stroke={BLUE} strokeWidth="2.5" strokeLinejoin="round" />
          {tape(60, 32, 8)}
          {tape(140, 180, -6)}
        </g>
        <g transform="rotate(-9 120 360)">
          <rect x="45" y="300" width="140" height="120" rx="10" fill="#fff" stroke={BLUE} strokeWidth="2" />
          <path d="M70 335 h90 M70 360 h70 M70 385 h80" stroke={SOFT} strokeWidth="6" strokeLinecap="round" />
        </g>
      </svg>
    </>
  );
}

/** Fire escapes: thin blue line drawings of a walk-up at each edge. */
function FireEscape() {
  const escape = (x: number, top: number, floors: number) => {
    const out = [];
    for (let i = 0; i < floors; i++) {
      const y = top + i * 90;
      out.push(
        <g key={i}>
          <path d={`M${x} ${y} h120 M${x} ${y + 6} h120 M${x} ${y} v-34 M${x + 120} ${y} v-34 M${x} ${y - 34} h120`} />
          {Array.from({ length: 9 }, (_, k) => <path key={k} d={`M${x + 8 + k * 13} ${y} v-34`} opacity=".5" />)}
          {i < floors - 1 && <path d={`M${x + (i % 2 ? 100 : 20)} ${y + 6} L${x + (i % 2 ? 20 : 100)} ${y + 90}`} />}
          {i < floors - 1 && Array.from({ length: 6 }, (_, k) => {
            const t = (k + 1) / 7;
            const sx = x + (i % 2 ? 100 - 80 * t : 20 + 80 * t);
            return <path key={k} d={`M${sx - 8} ${y + 6 + 84 * t} h16`} opacity=".6" />;
          })}
        </g>,
      );
    }
    return out;
  };
  const windows = (x: number, top: number, rows: number) =>
    Array.from({ length: rows }, (_, r) => (
      <g key={r}>
        <rect x={x} y={top + r * 90} width="30" height="44" />
        <rect x={x + 150} y={top + r * 90} width="30" height="44" />
      </g>
    ));
  return (
    <>
      <svg className="absolute top-0 -left-10 h-full w-[260px]" viewBox="0 0 260 900" preserveAspectRatio="xMinYMin slice">
        <g fill="none" stroke={BLUE} strokeWidth="1.5" opacity=".38">
          <path d="M20 900 V60 h220 v840" />
          {windows(45, 110, 9)}
          {escape(70, 150, 9)}
        </g>
      </svg>
      <svg className="absolute top-0 -right-10 h-full w-[260px]" viewBox="0 0 260 900" preserveAspectRatio="xMaxYMin slice">
        <g fill="none" stroke={BLUE} strokeWidth="1.5" opacity=".38">
          <path d="M20 900 V140 h220 v760" />
          <path d="M150 140 v-20 M200 140 v-20 M140 120 h70 M145 120 v-48 a30 10 0 0 1 60 0 v48 M140 72 l35 -22 l35 22" />
          {windows(45, 190, 8)}
          {escape(70, 230, 8)}
        </g>
      </svg>
    </>
  );
}

/** Marker doodles: hand-drawn arrows, stars, scribbles and underlines. */
function Marker() {
  return (
    <>
      <svg className="absolute top-24 -left-4 h-[640px] w-[230px]" viewBox="0 0 230 640">
        <g fill="none" stroke={BLUE} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity=".55">
          <path d="M40 90 c30 -40 90 -40 120 -10 c25 25 5 70 -40 70 c-50 0 -70 -40 -40 -70 c20 -20 70 -25 100 5" />
          <path d="M60 260 l14 -34 l14 34 l-36 -22 h44 z" />
          <path d="M40 380 q40 -30 80 0 t80 0" />
          <path d="M40 400 q40 -30 80 0 t80 0" opacity=".6" />
          <path d="M60 520 c40 10 80 40 100 80 M160 600 l-4 -30 M160 600 l-28 -8" />
        </g>
      </svg>
      <svg className="absolute top-36 -right-4 h-[620px] w-[230px]" viewBox="0 0 230 620">
        <g fill="none" stroke={BLUE} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" opacity=".55">
          <path d="M60 60 l60 60 M120 60 l-60 60" />
          <path d="M150 180 c-50 -10 -100 30 -80 80 c15 40 80 40 100 0" />
          <path d="M170 260 l6 -20 M170 260 l-20 -4" />
          <path d="M50 380 l20 -20 l20 20 l20 -20 l20 20 l20 -20 l20 20" />
          <path d="M100 500 l8 18 l20 2 l-15 13 l5 20 l-18 -10 l-18 10 l5 -20 l-15 -13 l20 -2 z" />
        </g>
      </svg>
    </>
  );
}
