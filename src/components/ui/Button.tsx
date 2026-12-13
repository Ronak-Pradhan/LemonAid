import type { ButtonHTMLAttributes, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cx } from "./cx";

type Variant = "primary" | "secondary" | "quiet" | "danger";
type Size = "md" | "lg";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  loading?: boolean;
  block?: boolean;
};

const variants: Record<Variant, string> = {
  primary: "bg-[image:var(--metal-dark)] text-[#f4f1ea] shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_10px_24px_-12px_rgba(30,32,36,0.6)] hover:brightness-110",
  secondary: "bg-[image:var(--metal-light)] text-ink border border-rule-strong/60 shadow-[inset_0_1px_0_#fff,0_6px_16px_-10px_rgba(30,32,36,0.35)] hover:brightness-[1.02]",
  quiet: "bg-transparent text-ink underline-offset-4 hover:underline",
  danger: "bg-alert text-white hover:bg-[#981d14]",
};

/* Disabled reads as "not yet", not as a dark block: a pale fill and muted text. */
const inert: Record<Variant, string> = {
  primary: "bg-rule/45 text-ink-2",
  secondary: "bg-sheet text-ink-2 border-2 border-rule",
  quiet: "bg-transparent text-ink-2",
  danger: "bg-rule/45 text-ink-2",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-4 text-base",
  lg: "min-h-14 px-6 text-lg",
};

export function Button({ variant = "primary", size = "md", icon, loading, block, disabled, className, children, ...rest }: ButtonProps) {
  const off = disabled && !loading;
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-[var(--radius-button)] font-semibold",
        "transition-[background-color,color,transform] duration-150",
        off ? cx("cursor-not-allowed", inert[variant]) : cx(variants[variant], !loading && "active:scale-[0.98]"),
        loading && "cursor-progress",
        sizes[size],
        block && "w-full",
        className,
      )}
    >
      {loading ? <LoaderCircle aria-hidden className="size-5 animate-spin" /> : icon}
      <span>{children}</span>
    </button>
  );
}
