import * as React from "react";
import { cn } from "@/lib/cn";

type Tone = "info" | "success" | "warning" | "danger";

const toneStyles: Record<Tone, string> = {
  info: "border-info/25 bg-info-subtle text-info",
  success: "border-success/25 bg-success-subtle text-success",
  warning: "border-warning/25 bg-warning-subtle text-warning",
  danger: "border-danger/25 bg-danger-subtle text-danger",
};

const icons: Record<Tone, React.ReactNode> = {
  info: <path d="M8 1a7 7 0 100 14A7 7 0 008 1zm.75 6a.75.75 0 00-1.5 0v4a.75.75 0 001.5 0V7zM8 4a1 1 0 110 2 1 1 0 010-2z" />,
  success: <path d="M8 1a7 7 0 100 14A7 7 0 008 1zm3.03 5.28l-3.5 4.5a.75.75 0 01-1.12.07l-2-2a.75.75 0 111.06-1.06l1.4 1.4 2.98-3.84a.75.75 0 011.18.93z" />,
  warning: <path d="M7.13 2.2a1 1 0 011.74 0l5.5 9.55A1 1 0 0113.5 13.3h-11a1 1 0 01-.87-1.55L7.13 2.2zM8 5.5a.75.75 0 00-.75.75v2.5a.75.75 0 001.5 0v-2.5A.75.75 0 008 5.5zm0 5a1 1 0 100 2 1 1 0 000-2z" />,
  danger: <path d="M8 1a7 7 0 100 14A7 7 0 008 1zm0 3.25a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0V5A.75.75 0 018 4.25zM8 10a1 1 0 110 2 1 1 0 010-2z" />,
};

export function Alert({
  tone = "info", title, children, className, action,
}: {
  tone?: Tone; title?: string; children?: React.ReactNode;
  className?: string; action?: React.ReactNode;
}) {
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-lg border px-4 py-3", toneStyles[tone], className)}
    >
      <svg viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0" fill="currentColor" aria-hidden="true">
        {icons[tone]}
      </svg>
      <div className="min-w-0 flex-1">
        {title && <p className="text-base font-semibold">{title}</p>}
        {children && <div className={cn("text-sm leading-relaxed", title && "mt-0.5", "text-content-secondary")}>{children}</div>}
      </div>
      {action}
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn("relative overflow-hidden rounded-md bg-surface-hover", className)}
    >
      <div className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-black/[0.04] to-transparent dark:via-white/[0.06]" />
    </div>
  );
}

export function EmptyState({
  icon, title, description, action, className,
}: {
  icon?: React.ReactNode; title: string; description?: string;
  action?: React.ReactNode; className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center px-6 py-14 text-center", className)}>
      {icon && (
        <div className="mb-4 flex size-12 items-center justify-center rounded-xl border border-line bg-surface-sunken text-content-tertiary">
          {icon}
        </div>
      )}
      <h3 className="text-lg font-semibold text-content">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-base text-content-secondary">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/**
 * Linear progress. `value` is 0-100.
 * Always renders an accessible value — a bare coloured bar tells a screen
 * reader nothing.
 */
export function Progress({
  value, className, tone = "accent", label,
}: {
  value: number; className?: string;
  tone?: "accent" | "success" | "warning" | "danger"; label?: string;
}) {
  const pct = Math.max(0, Math.min(100, value));
  // Chart tokens, not UI status tokens — see app/globals.css.
  const bar = {
    accent: "bg-accent", success: "bg-chart-good",
    warning: "bg-chart-warn", danger: "bg-chart-bad",
  }[tone];
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(pct)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("h-1.5 w-full overflow-hidden rounded-full bg-surface-hover", className)}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-500 ease-out", bar)}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/**
 * Score ring used on the report and dashboard.
 * Band colour is derived from the score so a number and its colour can never
 * disagree.
 */
export function ScoreRing({
  score, size = 112, strokeWidth = 9, label,
}: { score: number; size?: number; strokeWidth?: number; label?: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const r = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * r;
  const tone =
    clamped >= 75 ? "text-chart-good" : clamped >= 50 ? "text-chart-warn" : "text-chart-bad";

  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={label ?? `Score ${clamped} out of 100`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={strokeWidth}
          className="stroke-surface-hover" />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={strokeWidth}
          strokeLinecap="round" className={cn("transition-[stroke-dashoffset] duration-700 ease-out", tone)}
          stroke="currentColor"
          strokeDasharray={circumference}
          strokeDashoffset={circumference - (clamped / 100) * circumference}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className={cn("tabular text-3xl font-bold leading-none", tone)}>{clamped}</span>
        <span className="mt-0.5 text-2xs font-medium uppercase tracking-wider text-content-tertiary">/ 100</span>
      </div>
    </div>
  );
}
