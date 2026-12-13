import type { ReactNode } from "react";
import { cx } from "./cx";

/*
  Figure = the one bold element. A big tabular number on the lemon highlighter
  band, with a plain caption. Use once per screen (clock elapsed time, abatement
  range, heat complaints this season).
*/
export function Figure({ value, unit, caption, mark = true, size = "lg", className }: { value: ReactNode; unit?: ReactNode; caption: ReactNode; mark?: boolean; size?: "md" | "lg"; className?: string }) {
  return (
    <div className={className}>
      <p className={cx("tabular font-extrabold leading-none tracking-tight", size === "lg" ? "text-5xl sm:text-6xl" : "text-4xl")}>
        <span className={cx(mark && "highlight")}>{value}</span>
        {unit && <span className="ml-2 text-2xl font-bold text-ink-2 sm:text-3xl">{unit}</span>}
      </p>
      <p className="mt-2 text-base text-ink-2">{caption}</p>
    </div>
  );
}
