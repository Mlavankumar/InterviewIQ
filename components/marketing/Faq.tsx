"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

const ITEMS = [
  {
    q: "How is this different from a list of practice questions?",
    a: "A question bank does not read your answer. InterviewIQPlus analyses every response and decides what to ask next from it — if you name a technology without explaining how you used it, the next question is about that specific gap. The interview branches based on what you actually said.",
  },
  {
    q: "What does it do with my resume?",
    a: "It extracts your skills, projects, education, experience and certifications into structured data, which you review and correct before any interview starts. Questions are then traceable to something you actually claimed. It will not invent a project, employer or certification you did not list.",
  },
  {
    q: "Is my resume sent to an AI provider?",
    a: "Yes. Resume text and your answers are sent to the configured AI provider (Gemini, OpenAI or Anthropic) to generate questions and evaluate responses. Nothing is shared with other users, and your interviews are visible only to your account.",
  },
  {
    q: "How are the scores calculated?",
    a: "Each answer is scored on five criteria: technical accuracy, conceptual understanding, depth, relevance and clarity. Each interview mode weights those differently — an HR answer is not graded on technical correctness. The overall score is computed by the server from the criterion scores against a fixed rubric, not taken from the model's own summary figure.",
  },
  {
    q: "Can it tell whether I will pass a real interview?",
    a: "No, and it does not claim to. It shows where your explanations were thin and what a stronger answer would have covered. It is practice and diagnosis, not a prediction of a hiring decision.",
  },
  {
    q: "What happens if the AI provider is unavailable?",
    a: "The interview continues, but any answer scored without the model is clearly labelled as scored by a local fallback rather than the AI interviewer. A degraded score is never presented as a real evaluation.",
  },
];

export function Faq() {
  const [open, setOpen] = React.useState<number | null>(0);

  return (
    <div className="mx-auto mt-10 max-w-3xl divide-y divide-line overflow-hidden rounded-xl border border-line bg-surface">
      {ITEMS.map((item, i) => {
        const isOpen = open === i;
        return (
          <div key={i}>
            <h3>
              <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={`faq-panel-${i}`}
                id={`faq-trigger-${i}`}
                onClick={() => setOpen(isOpen ? null : i)}
                className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-surface-hover"
              >
                <span className="text-md font-semibold text-content">{item.q}</span>
                <svg
                  viewBox="0 0 20 20"
                  className={cn(
                    "size-4 shrink-0 text-content-tertiary transition-transform duration-200 ease-out",
                    isOpen && "rotate-180",
                  )}
                  fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 8l5 5 5-5" />
                </svg>
              </button>
            </h3>
            <div
              id={`faq-panel-${i}`}
              role="region"
              aria-labelledby={`faq-trigger-${i}`}
              hidden={!isOpen}
              className="px-5 pb-5"
            >
              <p className="text-pretty text-base leading-relaxed text-content-secondary">{item.a}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
