import { Link, Route, Routes } from "react-router";
import { Badge } from "../../components/ui/index.ts";
import { DIRECTIONS } from "./stringlog/parts.tsx";
import { Direction1 } from "./stringlog/Direction1.tsx";
import { Direction2 } from "./stringlog/Direction2.tsx";

/* /lab/stringlog: three throwaway prototype directions for the animated String run log (not linked from the app). */
export function StringLogLab() {
  return (
    <Routes>
      <Route index element={<LabIndex />} />
      <Route path="1" element={<Direction1 />} />
      <Route path="2" element={<Direction2 />} />
      <Route path="*" element={<LabIndex />} />
    </Routes>
  );
}

function LabIndex() {
  return (
    <div className="max-w-3xl space-y-6">
      <header className="space-y-2">
        <Badge kind="prototype">Prototype</Badge>
        <h1 className="text-4xl sm:text-5xl">String run log lab</h1>
        <p className="text-lg text-ink-2">
          Three ways to show the address check at work: which site String is on, what it found there and why it moves on. Each plays the real recorded run for 260 Ocean Parkway or a Zillow link.
        </p>
      </header>
      <ol className="space-y-3">
        {DIRECTIONS.map((d) => (
          <li key={d.n}>
            <Link
              to={`/lab/stringlog/${d.n}`}
              className="flex items-start gap-4 rounded-[var(--radius-surface)] border border-rule/80 bg-sheet p-4 shadow-card transition-colors hover:bg-lemon-soft/50"
            >
              <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-lemon font-semibold tabular">{d.n}</span>
              <span>
                <span className="block text-lg font-semibold">{d.name}</span>
                <span className="block text-ink-2">{d.line}</span>
              </span>
            </Link>
          </li>
        ))}
      </ol>
    </div>
  );
}
