"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { apiFetch, ApiError } from "@/src/lib/apiClient";
import { Button, Badge, Alert, Textarea, Progress, Spinner } from "@/components/ui";
import { Logo } from "@/components/marketing/Chrome";
import { coerceInterviewMode, MODE_DEFINITIONS } from "@/lib/interviewModes";
import { cn } from "@/lib/cn";

interface Question { id: string; text: string; competency: string; type: "MAIN" | "FOLLOW_UP"; }
interface ProgressState { current: number; estimatedTotal: number; }
interface HistoryTurn { question: string; competency: string; type: string; answer: string; }

type AnswerResponse =
  | { type: "FOLLOW_UP" | "NEXT_QUESTION"; question: Question; progress: ProgressState; analysisSource?: string; degradedReason?: string | null }
  | { type: "COMPLETED"; interviewId: string; analysisSource?: string; degradedReason?: string | null };

export default function InterviewRoomPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const interviewId = params.id;

  const [targetRole, setTargetRole] = useState("");
  const [interviewType, setInterviewType] = useState("");
  const [question, setQuestion] = useState<Question | null>(null);
  const [progress, setProgress] = useState<ProgressState>({ current: 0, estimatedTotal: 10 });
  const [history, setHistory] = useState<HistoryTurn[]>([]);
  const [answer, setAnswer] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [degraded, setDegraded] = useState<string | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [elapsed, setElapsed] = useState(0);

  const endRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const startedAt = useRef(Date.now());

  useEffect(() => {
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt.current) / 1000)), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const state = await apiFetch<{
          status: string; targetRole: string; interviewType: string;
          progress: ProgressState; currentQuestion: Question | null; history: HistoryTurn[];
        }>(`/api/interviews/${interviewId}`);

        setTargetRole(state.targetRole);
        setInterviewType(state.interviewType);
        setHistory(state.history);

        if (state.status === "COMPLETED") {
          router.push(`/interview/${interviewId}/feedback`);
          return;
        }

        if (state.currentQuestion) {
          setQuestion(state.currentQuestion);
          setProgress(state.progress);
        } else {
          const started = await apiFetch<{ question: Question; progress: ProgressState }>(
            `/api/interviews/${interviewId}/start`, { method: "POST" },
          );
          setQuestion(started.question);
          setProgress(started.progress);
        }
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Could not load this interview.");
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interviewId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
    if (!submitting) textareaRef.current?.focus();
  }, [history.length, question, submitting]);

  async function handleSubmit() {
    // Guard against a double submit creating two answers for one question.
    if (!question || !answer.trim() || submitting) return;

    const submitted = answer;
    const asked = question;
    setSubmitting(true);
    setError(null);

    try {
      const result = await apiFetch<AnswerResponse>(`/api/interviews/${interviewId}/answer`, {
        method: "POST",
        body: JSON.stringify({ questionId: asked.id, answer: submitted }),
      });

      setHistory((h) => [...h, { question: asked.text, competency: asked.competency, type: asked.type, answer: submitted }]);
      setAnswer("");

      // Tell the candidate immediately if no model graded that answer, rather
      // than letting them finish the whole interview believing one did.
      setDegraded(
        result.analysisSource && result.analysisSource !== "ai"
          ? result.degradedReason ?? "That answer was scored locally, not by the AI interviewer."
          : null,
      );

      if (result.type === "COMPLETED") {
        await apiFetch(`/api/interviews/${interviewId}/complete`, { method: "POST" });
        router.push(`/interview/${interviewId}/feedback`);
        return;
      }

      setQuestion(result.question);
      setProgress(result.progress);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit your answer.");
    } finally {
      setSubmitting(false);
    }
  }

  async function endInterview() {
    setSubmitting(true);
    try {
      await apiFetch(`/api/interviews/${interviewId}/complete`, { method: "POST" });
      router.push(`/interview/${interviewId}/feedback`);
    } catch {
      setError("Could not end the interview.");
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-dvh items-center justify-center gap-3 bg-canvas">
        <Spinner className="size-5 text-accent" />
        <p className="text-base text-content-secondary">Loading your interview…</p>
      </div>
    );
  }

  const mode = MODE_DEFINITIONS[coerceInterviewMode(interviewType)];
  const pct = progress.estimatedTotal ? (progress.current / progress.estimatedTotal) * 100 : 0;
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  return (
    <div className="flex min-h-dvh flex-col bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas/90 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-3xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="min-w-0">
            <Logo compact />
            <p className="mt-0.5 truncate text-sm text-content-tertiary">
              {targetRole} · {mode.label}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="tabular text-sm font-semibold text-content">
                {progress.current} / ~{progress.estimatedTotal}
              </p>
              <p className="tabular text-2xs text-content-tertiary">{mm}:{ss}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setConfirmExit(true)}>End</Button>
          </div>
        </div>
        <Progress value={pct} label="Interview progress" className="h-1 rounded-none" />
      </header>

      {confirmExit && (
        <div className="border-b border-line bg-warning-subtle">
          <div className="mx-auto flex w-full max-w-3xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-base text-content-secondary">
              End the interview now? You will get a report on what you have answered so far.
            </p>
            <div className="flex gap-2">
              <Button variant="ghost" size="sm" onClick={() => setConfirmExit(false)}>Keep going</Button>
              <Button size="sm" loading={submitting} onClick={endInterview}>End and see report</Button>
            </div>
          </div>
        </div>
      )}

      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:px-6">
        <div className="space-y-6">
          {history.map((turn, idx) => (
            <div key={idx} className="space-y-2.5">
              <Bubble role="ai" competency={turn.competency} isFollowUp={turn.type === "FOLLOW_UP"}>
                {turn.question}
              </Bubble>
              <Bubble role="candidate">{turn.answer}</Bubble>
            </div>
          ))}

          {question && (
            <Bubble role="ai" competency={question.competency} isFollowUp={question.type === "FOLLOW_UP"} current>
              {question.text}
            </Bubble>
          )}

          {submitting && (
            <div className="flex items-center gap-2 pl-10 text-sm text-content-tertiary" aria-live="polite">
              <Spinner className="size-3.5" />
              Reading your answer…
            </div>
          )}

          <div ref={endRef} />
        </div>
      </main>

      <div className="sticky bottom-0 border-t border-line bg-canvas/90 backdrop-blur-xl">
        <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6">
          {error && <Alert tone="danger" className="mb-3">{error}</Alert>}
          {degraded && (
            <Alert tone="warning" title="That answer was not graded by the AI" className="mb-3">
              {degraded}
            </Alert>
          )}

          <Textarea
            ref={textareaRef}
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === "Enter") { e.preventDefault(); void handleSubmit(); }
            }}
            placeholder="Type your answer. Explain your reasoning, not just the conclusion."
            rows={4}
            disabled={submitting}
            aria-label="Your answer"
            className="min-h-[6rem]"
          />

          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="hidden text-sm text-content-tertiary sm:block">
              <kbd className="rounded border border-line bg-surface-sunken px-1.5 py-0.5 font-mono text-2xs">Ctrl</kbd>
              {" + "}
              <kbd className="rounded border border-line bg-surface-sunken px-1.5 py-0.5 font-mono text-2xs">Enter</kbd>
              {" to submit"}
            </p>
            <Button
              onClick={handleSubmit}
              loading={submitting}
              disabled={!answer.trim()}
              className="w-full sm:w-auto"
            >
              Submit answer
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

function Bubble({
  role, children, competency, isFollowUp, current,
}: {
  role: "ai" | "candidate"; children: React.ReactNode;
  competency?: string; isFollowUp?: boolean; current?: boolean;
}) {
  if (role === "candidate") {
    return (
      <div className="pl-10">
        <p className="rounded-xl rounded-tr-sm bg-ink-800 px-3.5 py-2.5 text-base leading-relaxed text-white dark:bg-surface-raised dark:text-content dark:ring-1 dark:ring-line-strong">
          {children}
        </p>
      </div>
    );
  }

  return (
    <div>
      {(competency || isFollowUp) && (
        <div className="mb-1.5 flex items-center gap-1.5 pl-10">
          {isFollowUp && (
            <svg viewBox="0 0 16 16" className="size-3 text-accent" fill="currentColor" aria-hidden="true">
              <path d="M8 1l1.8 4.2L14 7l-4.2 1.8L8 13l-1.8-4.2L2 7l4.2-1.8z" />
            </svg>
          )}
          <span className={cn("text-2xs font-bold uppercase tracking-[0.12em]", isFollowUp ? "text-accent" : "text-content-tertiary")}>
            {isFollowUp ? "Follow-up" : competency}
          </span>
        </div>
      )}
      <div className="flex gap-3">
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-ink-800 text-2xs font-bold text-white dark:bg-surface-raised dark:text-content dark:ring-1 dark:ring-line-strong">
          AI
        </span>
        <p
          className={cn(
            "rounded-xl rounded-tl-sm border px-3.5 py-2.5 leading-relaxed",
            current
              ? "border-line-strong bg-surface text-md font-medium text-content shadow-xs"
              : "border-line bg-surface-sunken/70 text-base text-content",
          )}
        >
          {children}
        </p>
      </div>
    </div>
  );
}
