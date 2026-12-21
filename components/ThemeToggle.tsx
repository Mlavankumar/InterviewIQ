"use client";

import * as React from "react";
import { useTheme, type Theme } from "./ThemeProvider";
import { cn } from "@/lib/cn";

const OPTIONS: { value: Theme; label: string; icon: React.ReactNode }[] = [
  {
    value: "light", label: "Light",
    icon: <path d="M10 14a4 4 0 100-8 4 4 0 000 8zM10 1.5v2M10 16.5v2M18.5 10h-2M3.5 10h-2M15.95 4.05l-1.4 1.4M5.45 14.55l-1.4 1.4M15.95 15.95l-1.4-1.4M5.45 5.45l-1.4-1.4" />,
  },
  {
    value: "system", label: "System",
    icon: <path d="M3 4.5h14v8H3zM7 16.5h6M10 12.5v4" />,
  },
  {
    value: "dark", label: "Dark",
    icon: <path d="M16 11.2A6.5 6.5 0 018.8 4a6.5 6.5 0 107.2 7.2z" />,
  },
];

/** Segmented control. Explicit Light/System/Dark rather than a two-state
 *  toggle, because a toggle cannot express "follow the OS". */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();

  return (
    <div
      role="radiogroup"
      aria-label="Colour theme"
      className={cn("inline-flex items-center gap-0.5 rounded-lg border border-line bg-surface-sunken p-0.5", className)}
    >
      {OPTIONS.map((o) => {
        const active = theme === o.value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={o.label}
            title={o.label}
            onClick={() => setTheme(o.value)}
            className={cn(
              "inline-flex size-7 items-center justify-center rounded-[0.4rem] transition-colors duration-150",
              active
                ? "bg-surface text-content shadow-xs"
                : "text-content-tertiary hover:text-content-secondary",
            )}
          >
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor"
              strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              {o.icon}
            </svg>
          </button>
        );
      })}
    </div>
  );
}
