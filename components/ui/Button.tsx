import * as React from "react";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger" | "link";
type Size = "sm" | "md" | "lg";

const base =
  "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold " +
  "transition-[background-color,border-color,color,box-shadow,transform] duration-150 ease-out " +
  "disabled:pointer-events-none disabled:opacity-50 active:translate-y-px";

const variants: Record<Variant, string> = {
  primary:
    "bg-accent text-accent-text shadow-sm hover:bg-accent-hover " +
    // Inner top highlight gives the fill dimension without a gradient.
    "before:absolute before:inset-0 before:rounded-[inherit] before:bg-gradient-to-b before:from-white/14 before:to-transparent before:pointer-events-none",
  secondary:
    "border border-line-strong bg-surface text-content shadow-xs hover:bg-surface-hover",
  ghost: "text-content-secondary hover:bg-surface-hover hover:text-content",
  danger: "bg-danger text-white shadow-sm hover:brightness-110",
  link: "text-accent underline-offset-4 hover:underline px-0",
};

const sizes: Record<Size, string> = {
  sm: "h-8 px-3 text-sm",
  md: "h-10 px-4 text-base",
  lg: "h-12 px-6 text-md",
};

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  /** Render the label but reserve width — used for icon-only buttons. */
  iconOnly?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", loading, iconOnly, children, disabled, ...props }, ref) => (
    <button
      ref={ref}
      // A loading button must not be clickable twice — this is the server-side
      // duplicate-submission guard's client counterpart.
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        base,
        variants[variant],
        sizes[size],
        iconOnly && "aspect-square px-0",
        variant !== "link" && "border-0",
        className,
      )}
      {...props}
    >
      {loading && <Spinner className="size-4" />}
      <span className={cn(loading && "opacity-80")}>{children}</span>
    </button>
  ),
);
Button.displayName = "Button";

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("animate-spin", className)} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2.5" className="opacity-25" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}
