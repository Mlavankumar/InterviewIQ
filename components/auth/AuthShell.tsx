import * as React from "react";
import Link from "next/link";
import { Logo } from "@/components/marketing/Chrome";
import { ThemeToggle } from "@/components/ThemeToggle";

/** Two-pane auth layout: form on the left, product reassurance on the right.
 *  The right pane is decorative and hidden below `lg`, so it never competes
 *  with the form on a phone. */
export function AuthShell({
  title, subtitle, children, footer,
}: {
  title: string; subtitle: string;
  children: React.ReactNode; footer: React.ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" aria-label="InterviewIQPlus home" className="rounded-md">
            <Logo />
          </Link>
          <ThemeToggle />
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-sm">
            <h1 className="text-3xl font-bold tracking-[-0.025em] text-content">{title}</h1>
            <p className="mt-2 text-md text-content-secondary">{subtitle}</p>
            <div className="mt-8">{children}</div>
            <div className="mt-6 text-base text-content-secondary">{footer}</div>
          </div>
        </div>
      </div>

      <aside className="relative hidden flex-col justify-between overflow-hidden bg-ink-800 p-10 dark:bg-surface-raised dark:border-l dark:border-line lg:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-accent/10 blur-3xl"
        />
        <div className="relative">
          <p className="text-2xs font-bold uppercase tracking-[0.14em] text-accent">
            Why this is different
          </p>
          <h2 className="mt-4 max-w-sm text-balance text-3xl font-bold leading-tight text-white dark:text-content">
            It reads your answer before it asks the next question.
          </h2>
        </div>

        <ul className="relative space-y-5">
          {[
            ["Grounded in your resume", "Questions trace to claims you actually made."],
            ["Follow-ups, not a script", "Vague answers get probed. Strong ones get harder."],
            ["Scores you can audit", "Five criteria, with evidence attached to each one."],
          ].map(([t, d]) => (
            <li key={t} className="flex gap-3">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" aria-hidden="true" />
              <div>
                <p className="text-md font-semibold text-white dark:text-content">{t}</p>
                <p className="mt-0.5 text-base text-white/60 dark:text-content-secondary">{d}</p>
              </div>
            </li>
          ))}
        </ul>

        <p className="relative text-sm text-white/40 dark:text-content-tertiary">
          Don&apos;t just prepare answers. Prepare to be interviewed.
        </p>
      </aside>
    </div>
  );
}
