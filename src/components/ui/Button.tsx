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
  primary: "bg-ink text-white shadow-[0_6px_20px_rgba(0,0,0,0.12)] hover:bg-[#2a2a2a] active:bg-black",
  secondary: "bg-sheet text-ink border border-rule-strong hover:bg-paper",
  quiet: "bg-transparent text-ink underline-offset-4 hover:underline",
  danger: "bg-alert text-white hover:bg-[#981d14]",
};

const sizes: Record<Size, string> = {
  md: "min-h-11 px-4 text-base",
  lg: "min-h-14 px-6 text-lg",
};

export function Button({ variant = "primary", size = "md", icon, loading, block, disabled, className, children, ...rest }: ButtonProps) {
  return (
    <button
      {...rest}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        "inline-flex items-center justify-center gap-2 rounded-full font-medium",
        "transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-55",
        variants[variant],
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
