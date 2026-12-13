/*
  Backdrop for /report and /address: thin blue line drawings of NYC walk-up
  fire escapes at both edges. Decorative only (aria-hidden, no clicks) and
  fainter on small screens, where it sits behind the content.
*/

const BLUE = "#8a8475"; // warm pencil grey (paper and ink theme)

export function StreetBackdrop() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden opacity-35 md:opacity-60 2xl:opacity-100">
      <FireEscape />
    </div>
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
