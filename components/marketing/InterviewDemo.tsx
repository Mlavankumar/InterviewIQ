"use client";

import * as React from "react";
import { Badge } from "@/components/ui";
import { cn } from "@/lib/cn";

/**
 * A replay of one adaptive exchange.
 *
 * This is a scripted illustration, not a live model call — it is labelled as
 * such in the UI. It exists because the product's core claim ("it probes what
 * you actually know") is impossible to convey in prose: you have to watch a
 * vague answer get caught.
 *
 * The exchange below is the worked example from the product spec: a resume
 * claim about a placement-prediction project, a confident but mechanism-free
 * answer, and the follow-up that exposes the gap.
 */

type Turn =
  | { role: "interviewer"; text: string; tag?: string; probe?: boolean }
  | { role: "candidate"; text: string; verdict?: { label: string; tone: "warning" | "success" } };

const TURNS: Turn[] = [
  {
    role: "interviewer",
    tag: "From your resume",
    text:
      "You list a Student Placement Prediction System built with Python and scikit-learn. What problem were you solving, and how did you choose your model?",
  },
  {
    role: "candidate",
    text:
      "I predicted whether a student would get placed. I used Random Forest because it reduces overfitting and gives better accuracy than a single decision tree.",
    verdict: { label: "Claim made, mechanism not shown", tone: "warning" },
  },
  {
    role: "interviewer",
    tag: "Adaptive follow-up",
    probe: true,
    text:
      "You said Random Forest reduces overfitting. Walk me through how bootstrap sampling and feature randomness actually produce that effect.",
  },
  {
    role: "candidate",
    text:
      "Each tree trains on a bootstrap sample, so they see different rows. At each split only a random subset of features is considered, so trees stop keying on the same dominant feature. Averaging decorrelated trees cuts variance without raising bias much.",
    verdict: { label: "Mechanism explained — topic cleared", tone: "success" },
  },
  {
    role: "interviewer",
    tag: "Depth increased",
    probe: true,
    text:
      "Good. Your dataset was likely imbalanced — far fewer unplaced students. What did accuracy hide, and which metric did you actually trust?",
  },
];

export function InterviewDemo({ className }: { className?: string }) {
  const [shown, setShown] = React.useState(1);
  const [paused, setPaused] = React.useState(false);
  const reduced = usePrefersReducedMotion();

  React.useEffect(() => {
    if (reduced) { setShown(TURNS.length); return; }
    if (paused || shown >= TURNS.length) return;
    const t = setTimeout(() => setShown((n) => n + 1), shown === 1 ? 1700 : 2600);
    return () => clearTimeout(t);
  }, [shown, paused, reduced]);

  const done = shown >= TURNS.length;

  return (
    <div
      className={cn("overflow-hidden rounded-2xl border border-line bg-surface shadow-lg", className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Window chrome */}
      <div className="flex items-center justify-between gap-3 border-b border-line bg-surface-sunken/70 px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="size-2.5 rounded-full bg-line-strong" />
          <span className="ml-2 text-sm font-medium text-content-secondary">
            Resume-Based Interview · ML Engineer
          </span>
        </div>
        <Badge tone="neutral" className="hidden sm:inline-flex">Illustration</Badge>
      </div>

      <div className="scrollbar-slim max-h-[30rem] space-y-4 overflow-y-auto p-4 sm:p-5">
        {TURNS.slice(0, shown).map((turn, i) => (
          <Turn key={i} turn={turn} />
        ))}

        {!done && !reduced && (
          <div className="flex items-center gap-2 pl-1 text-sm text-content-tertiary" aria-live="polite">
            <span className="flex gap-1">
              {[0, 1, 2].map((d) => (
                <span
                  key={d}
                  className="size-1.5 animate-bounce rounded-full bg-content-tertiary"
                  style={{ animationDelay: `${d * 140}ms`, animationDuration: "900ms" }}
                />
              ))}
            </span>
            thinking about that answer
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
        <p className="text-sm text-content-tertiary">
          {done ? "Scripted example of adaptive questioning" : "Replaying an exchange…"}
        </p>
        {done && (
          <button
            type="button"
            onClick={() => setShown(1)}
            className="rounded-md px-2.5 py-1 text-sm font-semibold text-accent hover:bg-accent-subtle"
          >
            Replay
          </button>
        )}
      </div>
    </div>
  );
}

function Turn({ turn }: { turn: Turn }) {
  if (turn.role === "interviewer") {
    return (
      <div className="animate-slide-up">
        {turn.tag && (
          <div className="mb-1.5 flex items-center gap-1.5 pl-0.5">
            {turn.probe && (
              <svg viewBox="0 0 16 16" className="size-3.5 text-accent" fill="currentColor" aria-hidden="true">
                <path d="M8 1l1.8 4.2L14 7l-4.2 1.8L8 13l-1.8-4.2L2 7l4.2-1.8z" />
              </svg>
            )}
            <span className={cn("text-2xs font-bold uppercase tracking-[0.12em]", turn.probe ? "text-accent" : "text-content-tertiary")}>
              {turn.tag}
            </span>
          </div>
        )}
        <div className="flex gap-3">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-ink-800 text-2xs font-bold text-white dark:bg-surface-raised dark:ring-1 dark:ring-line-strong">
            AI
          </span>
          <p className="rounded-xl rounded-tl-sm border border-line bg-surface-sunken/70 px-3.5 py-2.5 text-base leading-relaxed text-content">
            {turn.text}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-slide-up pl-10">
      <p className="rounded-xl rounded-tr-sm bg-ink-800 px-3.5 py-2.5 text-base leading-relaxed text-white dark:bg-surface-raised dark:ring-1 dark:ring-line-strong dark:text-content">
        {turn.text}
      </p>
      {turn.verdict && (
        <div className="mt-1.5 flex justify-end">
          <Badge tone={turn.verdict.tone} dot>{turn.verdict.label}</Badge>
        </div>
      )}
    </div>
  );
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = React.useState(false);
  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced;
}
