import type { CSSProperties, ReactNode } from "react";
import { cx } from "./cx";

/*
  Payment confirmation: the ring draws, the check draws, a small lemon burst.
  `animate` is true only when the payment just went through on this screen; a
  record that was already paid shows the finished state without motion.
  Reduced motion skips straight to the end (global rule in tokens.css).
*/
const BURST: { x: number; y: number; c: string }[] = [
  { x: 0, y: -46, c: "var(--color-lemon-deep)" },
  { x: 33, y: -33, c: "var(--color-brick)" },
  { x: 46, y: 0, c: "var(--color-lemon-deep)" },
  { x: 33, y: 33, c: "var(--color-ok)" },
  { x: 0, y: 46, c: "var(--color-lemon-deep)" },
  { x: -33, y: 33, c: "var(--color-brick)" },
  { x: -46, y: 0, c: "var(--color-lemon-deep)" },
  { x: -33, y: -33, c: "var(--color-ok)" },
];

export function PaymentConfirmed({
  title,
  amount,
  animate,
  children,
}: {
  title: string;
  amount?: string;
  animate: boolean;
  children?: ReactNode;
}) {
  const a = (cls: string) => (animate ? cls : "");
  return (
    <div role="status" className="flex flex-col items-center gap-3 rounded-[var(--radius-control)] bg-ok-tint px-4 py-5 text-center">
      <div className="relative grid size-16 place-items-center">
        {animate && (
          <>
            <span aria-hidden className="absolute inset-0 rounded-full border-2 border-lemon-deep animate-[pay-ring_900ms_ease-out_both]" />
            {BURST.map((b, i) => (
              <span
                key={i}
                aria-hidden
                className="absolute left-1/2 top-1/2 -ml-1 -mt-1 size-2 rounded-full animate-[pay-burst_750ms_ease-out_450ms_both]"
                style={{ background: b.c, "--bx": `${b.x}px`, "--by": `${b.y}px` } as CSSProperties}
              />
            ))}
          </>
        )}
        <svg viewBox="0 0 64 64" className={cx("size-16", a("animate-[pay-pop_500ms_cubic-bezier(.3,1.6,.5,1)_both]"))} aria-hidden>
          <circle cx="32" cy="32" r="28" fill="var(--color-ok)" className={a("animate-[pay-fill_300ms_ease-out_350ms_both]")} />
          <circle
            cx="32"
            cy="32"
            r="28"
            fill="none"
            stroke="var(--color-ok)"
            strokeWidth="4"
            strokeDasharray="176"
            className={a("animate-[pay-draw_450ms_ease-out_both]")}
            style={{ strokeDashoffset: 0 }}
          />
          <path
            d="M20 33 l8 8 l16 -18"
            fill="none"
            stroke="white"
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="40"
            className={a("animate-[pay-draw_300ms_ease-out_550ms_both]")}
            style={{ strokeDashoffset: 0, "--dash": 40 } as CSSProperties}
          />
        </svg>
      </div>
      <div className={cx("space-y-1", a("animate-[rise-in_400ms_ease-out_600ms_both]"))}>
        <p className="text-lg font-bold text-ok">{title}</p>
        {amount && <p className="tabular text-2xl font-bold text-ink">{amount}</p>}
        {children && <div className="space-y-1 text-ink">{children}</div>}
      </div>
    </div>
  );
}
