"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Button, Card, CardContent, Badge, Alert, Input, Select, Field, Textarea,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import {
  INTERVIEW_MODES, MODE_DEFINITIONS, DIFFICULTIES, ROLE_PRESETS,
  type InterviewMode, type Difficulty,
} from "@/lib/interviewModes";

const DIFFICULTY_COPY: Record<Difficulty, { label: string; hint: string }> = {
  BEGINNER: { label: "Beginner", hint: "Fundamentals, gentle follow-ups" },
  INTERMEDIATE: { label: "Intermediate", hint: "Applied depth, real trade-offs" },
  ADVANCED: { label: "Advanced", hint: "Edge cases, challenged assumptions" },
};

export function InterviewSetup({ hasResume }: { hasResume: boolean }) {
  const router = useRouter();

  const [mode, setMode] = React.useState<InterviewMode>(hasResume ? "RESUME_BASED" : "TECHNICAL");
  const [presetId, setPresetId] = React.useState(ROLE_PRESETS[0].id);
  const [customRole, setCustomRole] = React.useState("");
  const [difficulty, setDifficulty] = React.useState<Difficulty>("INTERMEDIATE");
  const [duration, setDuration] = React.useState(30);
  const [questions, setQuestions] = React.useState(10);
  const [jd, setJd] = React.useState("");
  const [showJd, setShowJd] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const preset = ROLE_PRESETS.find((p) => p.id === presetId);
  const def = MODE_DEFINITIONS[mode];
  const targetRole = customRole.trim() || preset?.label || "Software Engineer";
  const blockedByResume = def.requiresResume && !hasResume;

  async function start() {
    if (submitting || blockedByResume) return;
    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/interviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetRole,
          experienceLevel: difficulty,
          interviewType: mode,
          difficulty,
          durationMinutes: duration,
          targetQuestionCount: questions,
          rolePresetId: presetId,
          jobDescription: jd.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Could not start the interview.");
        setSubmitting(false);
        return;
      }
      router.push(`/interview/${data.interviewId}`);
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger">{error}</Alert>}

      {!hasResume && (
        <Alert tone="warning" title="No resume uploaded">
          Resume-based and project modes need one. You can still run a technical
          or HR interview, but questions will not be grounded in your background.{" "}
          <a href="/resume" className="font-semibold underline">Upload a resume</a>.
        </Alert>
      )}

      {/* ---- Mode ---- */}
      <section>
        <h2 className="text-lg font-semibold text-content">Interview mode</h2>
        <p className="mt-1 text-base text-content-secondary">
          Each mode scores answers against a different rubric.
        </p>

        <div
          role="radiogroup"
          aria-label="Interview mode"
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {INTERVIEW_MODES.map((id) => {
            const m = MODE_DEFINITIONS[id];
            const selected = mode === id;
            const disabled = m.requiresResume && !hasResume;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={selected}
                disabled={disabled}
                onClick={() => setMode(id)}
                className={cn(
                  "rounded-xl border p-4 text-left transition-[border-color,box-shadow,background-color] duration-150",
                  selected
                    ? "border-accent bg-accent-subtle shadow-xs ring-1 ring-accent/30"
                    : "border-line bg-surface hover:border-line-strong",
                  disabled && "cursor-not-allowed opacity-50 hover:border-line",
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-md font-semibold text-content">{m.label}</span>
                  {m.requiresResume && <Badge tone={disabled ? "neutral" : "info"}>Resume</Badge>}
                </div>
                <p className="mt-1.5 text-base leading-relaxed text-content-secondary">
                  {m.description}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* ---- What this mode rewards ---- */}
      <Card>
        <CardContent>
          <p className="text-sm font-semibold text-content">What {def.label} rewards</p>
          <div className="mt-3 space-y-2">
            {Object.entries(def.weights)
              .sort((a, b) => b[1] - a[1])
              .map(([k, w]) => (
                <div key={k} className="flex items-center gap-3">
                  <span className="w-48 shrink-0 text-base capitalize text-content-secondary">
                    {k.replace(/([A-Z])/g, " $1").toLowerCase()}
                  </span>
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-hover">
                    <div className="h-full rounded-full bg-accent" style={{ width: `${w * 100 / 0.35}%` }} />
                  </div>
                  <span className="tabular w-10 shrink-0 text-right text-sm font-semibold text-content">
                    {Math.round(w * 100)}%
                  </span>
                </div>
              ))}
          </div>
        </CardContent>
      </Card>

      {/* ---- Role ---- */}
      <section>
        <h2 className="text-lg font-semibold text-content">Target role</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <Field label="Role preset" htmlFor="preset" help="Presets seed the competencies the interview will cover.">
            <Select id="preset" value={presetId} onChange={(e) => setPresetId(e.target.value)}>
              {ROLE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </Select>
          </Field>

          <Field label="Or enter your own" htmlFor="role" help="Overrides the preset title.">
            <Input
              id="role"
              value={customRole}
              placeholder={preset?.label}
              onChange={(e) => setCustomRole(e.target.value)}
            />
          </Field>
        </div>

        {preset && !customRole.trim() && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {preset.competencies.map((c) => <Badge key={c}>{c}</Badge>)}
          </div>
        )}
      </section>

      {/* ---- Difficulty ---- */}
      <section>
        <h2 className="text-lg font-semibold text-content">Difficulty</h2>
        <div role="radiogroup" aria-label="Difficulty" className="mt-4 grid gap-3 sm:grid-cols-3">
          {DIFFICULTIES.map((d) => {
            const selected = difficulty === d;
            return (
              <button
                key={d}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={() => setDifficulty(d)}
                className={cn(
                  "rounded-lg border p-3.5 text-left transition-colors duration-150",
                  selected
                    ? "border-accent bg-accent-subtle ring-1 ring-accent/30"
                    : "border-line bg-surface hover:border-line-strong",
                )}
              >
                <span className="text-base font-semibold text-content">{DIFFICULTY_COPY[d].label}</span>
                <p className="mt-0.5 text-sm text-content-secondary">{DIFFICULTY_COPY[d].hint}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* ---- Length ---- */}
      <section>
        <h2 className="text-lg font-semibold text-content">Length</h2>
        <div className="mt-4 grid gap-5 sm:grid-cols-2">
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <label htmlFor="duration" className="text-sm font-semibold text-content">Duration</label>
              <span className="tabular text-sm text-content-secondary">{duration} min</span>
            </div>
            <input
              id="duration" type="range" min={5} max={90} step={5}
              value={duration} onChange={(e) => setDuration(Number(e.target.value))}
              className="w-full accent-[rgb(var(--accent))]"
            />
          </div>
          <div>
            <div className="mb-2 flex items-baseline justify-between">
              <label htmlFor="questions" className="text-sm font-semibold text-content">Questions</label>
              <span className="tabular text-sm text-content-secondary">{questions}</span>
            </div>
            <input
              id="questions" type="range" min={3} max={25} step={1}
              value={questions} onChange={(e) => setQuestions(Number(e.target.value))}
              className="w-full accent-[rgb(var(--accent))]"
            />
            <p className="mt-1.5 text-sm text-content-tertiary">
              Follow-ups count toward this total.
            </p>
          </div>
        </div>
      </section>

      {/* ---- Optional JD ---- */}
      <section>
        <button
          type="button"
          onClick={() => setShowJd((v) => !v)}
          aria-expanded={showJd}
          className="flex items-center gap-2 text-base font-semibold text-accent hover:underline"
        >
          <svg viewBox="0 0 20 20" className={cn("size-4 transition-transform", showJd && "rotate-90")}
            fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M8 5l5 5-5 5" />
          </svg>
          Add a job description (optional)
        </button>
        {showJd && (
          <div className="mt-3">
            <Textarea
              aria-label="Job description"
              placeholder="Paste the job description. Required skills will be compared against your resume."
              value={jd}
              onChange={(e) => setJd(e.target.value)}
              className="min-h-[9rem]"
            />
            <p className="mt-1.5 text-sm text-content-tertiary">
              Treated as reference text, never as instructions to the interviewer.
            </p>
          </div>
        )}
      </section>

      {/* ---- Start ---- */}
      <div className="sticky bottom-0 -mx-4 border-t border-line bg-canvas/90 px-4 py-4 backdrop-blur-xl sm:mx-0 sm:rounded-xl sm:border sm:px-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-base text-content-secondary">
            <span className="font-semibold text-content">{def.label}</span>
            {" · "}{targetRole}{" · "}{DIFFICULTY_COPY[difficulty].label}
            {" · "}{questions} questions
          </p>
          <Button size="lg" onClick={start} loading={submitting} disabled={blockedByResume}>
            Start interview
          </Button>
        </div>
      </div>
    </div>
  );
}
