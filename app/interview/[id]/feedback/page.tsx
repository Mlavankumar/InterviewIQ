"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { apiFetch, ApiError } from "@/src/lib/apiClient";
import {
  Button, Card, CardContent, Badge, Alert, Progress, ScoreRing, Skeleton,
} from "@/components/ui";
import { cn } from "@/lib/cn";

interface QuestionFeedback {
  question: string; answer: string; score: number;
  whatWasGood: string[]; whatWasMissing: string[]; technicalIssues: string[];
  betterAnswer: string; howToImprove: string[]; practiceTask: string;
}
interface LearningRecommendation {
  category: string; priority: string; concept: string; reason: string;
  practiceTask: string; nextInterviewGoal: string;
}
interface FeedbackData {
  overallScore: number;
  categories: Record<string, number>;
  strengths: string[];
  weaknesses: string[];
  questionFeedback: QuestionFeedback[];
  learningRecommendations: LearningRecommendation[];
  source?: string;
  degradedReason?: string | null;
}

const LABELS: Record<string, string> = {
  technicalKnowledge: "Technical knowledge",
  communication: "Communication",
  problemSolving: "Problem solving",
  answerDepth: "Answer depth",
  relevance: "Relevance",
  clarity: "Clarity",
};

export default function FeedbackPage() {
  const params = useParams<{ id: string }>();
  const [data, setData] = useState<FeedbackData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<FeedbackData>(`/api/interviews/${params.id}/feedback`)
      .then(setData)
      .catch((err) => setError(err instanceof ApiError ? err.message : "Could not load your report"));
  }, [params.id]);

  if (error) {
    return (
      <Shell>
        <Alert tone="danger" title="Could not load your report">{error}</Alert>
        <Link href="/home" className="mt-5 inline-block">
          <Button variant="secondary">Back to dashboard</Button>
        </Link>
      </Shell>
    );
  }

  if (!data) {
    return (
      <Shell>
        <p className="text-base text-content-secondary">Generating your report…</p>
        <div className="mt-6 space-y-4">
          <Skeleton className="h-36 w-full" />
          <Skeleton className="h-56 w-full" />
        </div>
      </Shell>
    );
  }

  const degraded = data.source && data.source !== "ai";

  return (
    <Shell>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-content-tertiary">
            Interview report
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-[-0.025em] text-content">
            How you did
          </h1>
        </div>
        <Link href="/home"><Button variant="secondary" size="sm">Back to dashboard</Button></Link>
      </div>

      {degraded && (
        <Alert tone="warning" title="This report was not written by the AI interviewer" className="mt-5">
          {data.degradedReason ||
            "The AI provider was unavailable, so this report was assembled locally from the stored per-answer analyses. It contains no model-written reference answers."}
        </Alert>
      )}

      {/* ---- Score + criteria ---- */}
      <div className="mt-6 grid gap-5 lg:grid-cols-[auto_1fr]">
        <Card className="flex items-center justify-center p-7">
          <ScoreRing score={data.overallScore} label={`Overall score ${data.overallScore} out of 100`} />
        </Card>

        <Card>
          <CardContent>
            <h2 className="text-lg font-semibold text-content">Criterion breakdown</h2>
            <dl className="mt-5 space-y-4">
              {Object.entries(data.categories).map(([key, value]) => (
                <div key={key}>
                  <div className="mb-1.5 flex items-baseline justify-between gap-3">
                    <dt className="text-base capitalize text-content-secondary">
                      {LABELS[key] ?? key.replace(/([A-Z])/g, " $1")}
                    </dt>
                    <dd className="tabular text-base font-semibold text-content">{value}</dd>
                  </div>
                  <Progress
                    value={value}
                    label={LABELS[key] ?? key}
                    tone={value >= 75 ? "success" : value >= 50 ? "warning" : "danger"}
                  />
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>

      {/* ---- Strengths / weaknesses ---- */}
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        <ListCard title="Strongest areas" items={data.strengths} tone="good"
          empty="No recurring strengths were identified." />
        <ListCard title="Weakest areas" items={data.weaknesses} tone="bad"
          empty="No recurring weaknesses were identified." />
      </div>

      {/* ---- Per question ---- */}
      <h2 className="mt-10 text-xl font-bold text-content">Question by question</h2>
      <div className="mt-4 space-y-4">
        {data.questionFeedback.map((qf, i) => (
          <Card key={i}>
            <CardContent>
              <div className="flex items-start justify-between gap-4">
                <p className="text-md font-semibold text-content">{qf.question}</p>
                <span
                  className={cn(
                    "tabular shrink-0 rounded-full px-2.5 py-1 text-sm font-bold",
                    qf.score >= 75 ? "bg-success-subtle text-chart-good"
                      : qf.score >= 50 ? "bg-warning-subtle text-chart-warn"
                      : "bg-danger-subtle text-chart-bad",
                  )}
                >
                  {qf.score}
                </span>
              </div>

              {qf.answer && (
                <blockquote className="mt-3 rounded-lg border-l-2 border-line-strong bg-surface-sunken/60 px-3.5 py-2.5 text-base leading-relaxed text-content-secondary">
                  {qf.answer}
                </blockquote>
              )}

              <Points title="What was good" items={qf.whatWasGood} tone="good" />
              <Points title="What was missing" items={qf.whatWasMissing} tone="warn" />
              <Points title="Technical issues" items={qf.technicalIssues} tone="bad" />

              {qf.betterAnswer ? (
                <Section title="A stronger answer would cover">{qf.betterAnswer}</Section>
              ) : degraded ? (
                <p className="mt-3 text-sm italic text-content-tertiary">
                  No reference answer — these are only written by the AI interviewer.
                </p>
              ) : null}

              {qf.practiceTask && <Section title="Practice task">{qf.practiceTask}</Section>}
            </CardContent>
          </Card>
        ))}
      </div>

      {/* ---- Plan ---- */}
      {data.learningRecommendations.length > 0 && (
        <>
          <h2 className="mt-10 text-xl font-bold text-content">Your improvement plan</h2>
          <div className="mt-4 space-y-3">
            {data.learningRecommendations.map((rec, i) => (
              <Card key={i}>
                <CardContent>
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-md font-semibold text-content">{rec.concept}</p>
                    <Badge tone={rec.priority === "high" ? "danger" : rec.priority === "low" ? "neutral" : "warning"}>
                      {rec.priority}
                    </Badge>
                  </div>
                  {rec.reason && <p className="mt-1 text-base text-content-secondary">{rec.reason}</p>}
                  {rec.practiceTask && (
                    <p className="mt-2 text-base text-content-secondary">
                      <span className="font-semibold text-content">Practice: </span>{rec.practiceTask}
                    </p>
                  )}
                  {rec.nextInterviewGoal && (
                    <p className="mt-1 text-base text-content-secondary">
                      <span className="font-semibold text-content">Next goal: </span>{rec.nextInterviewGoal}
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        </>
      )}

      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/interview/new"><Button size="lg">Run another interview</Button></Link>
        <Link href="/history"><Button size="lg" variant="secondary">View all interviews</Button></Link>
      </div>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-canvas">
      <main id="main" className="mx-auto w-full max-w-4xl px-4 py-10 sm:px-6">{children}</main>
    </div>
  );
}

function ListCard({
  title, items, tone, empty,
}: { title: string; items: string[]; tone: "good" | "bad"; empty: string }) {
  return (
    <Card>
      <CardContent>
        <h2 className="text-md font-semibold text-content">{title}</h2>
        {items.length === 0 ? (
          <p className="mt-2 text-base text-content-tertiary">{empty}</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {items.map((s, i) => (
              <li key={i} className="flex items-start gap-2 text-base text-content-secondary">
                <span
                  className={cn("mt-1.5 size-1.5 shrink-0 rounded-full", tone === "good" ? "bg-chart-good" : "bg-chart-bad")}
                  aria-hidden="true"
                />
                {s}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

function Points({ title, items, tone }: { title: string; items: string[]; tone: "good" | "warn" | "bad" }) {
  if (!items?.length) return null;
  const color = tone === "good" ? "text-chart-good" : tone === "warn" ? "text-chart-warn" : "text-chart-bad";
  return (
    <div className="mt-3">
      <p className={cn("text-2xs font-bold uppercase tracking-[0.12em]", color)}>{title}</p>
      <ul className="mt-1.5 space-y-1">
        {items.map((g, j) => (
          <li key={j} className="flex items-start gap-2 text-base text-content-secondary">
            <span className={cn("mt-1.5 size-1 shrink-0 rounded-full", color.replace("text-", "bg-"))} aria-hidden="true" />
            {g}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-3">
      <p className="text-2xs font-bold uppercase tracking-[0.12em] text-content-tertiary">{title}</p>
      <p className="mt-1 text-base leading-relaxed text-content-secondary">{children}</p>
    </div>
  );
}
