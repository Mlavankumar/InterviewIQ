import { prisma } from "./db";
import { coerceInterviewMode, MODE_DEFINITIONS } from "./interviewModes";
import type { InterviewFeedbackData } from "./types";

/**
 * Dashboard and progress metrics.
 *
 * Every figure here is computed from the user's own rows. Nothing is seeded,
 * sampled or hardcoded — if a user has no interviews, the numbers are empty
 * and the UI shows an empty state rather than a plausible-looking fake.
 * Master prompt PART 4: "Every metric must be calculated from actual database
 * records. Do not use fabricated statistics or hardcoded progress values."
 */

export interface CriterionAverages {
  technicalKnowledge: number;
  communication: number;
  problemSolving: number;
  answerDepth: number;
  relevance: number;
  clarity: number;
}

export interface InterviewListItem {
  id: string;
  targetRole: string;
  mode: string;
  modeLabel: string;
  difficulty: string;
  status: string;
  createdAt: string;
  completedAt: string | null;
  durationMinutes: number;
  questionCount: number;
  overallScore: number | null;
  /** "ai" | "heuristic" | "mock" — reports not written by a model are labelled. */
  reportSource: string | null;
}

export interface DashboardData {
  totals: {
    interviews: number;
    completed: number;
    inProgress: number;
    questionsAnswered: number;
  };
  averageScore: number | null;
  /** Oldest → newest, completed interviews only. */
  trend: { date: string; score: number; label: string }[];
  criteria: CriterionAverages | null;
  strengths: { text: string; count: number }[];
  weaknesses: { text: string; count: number }[];
  /** Criteria that have averaged below 60 across the last few interviews. */
  recurringWeakAreas: { criterion: string; average: number; interviews: number }[];
  recommendations: { concept: string; reason: string; practiceTask: string; priority: string }[];
  recent: InterviewListItem[];
  resume: { fileName: string; uploadedAt: string } | null;
  hasProfile: boolean;
  /** True when any stored report was not produced by a model. */
  hasDegradedReports: boolean;
}

function safeParse<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try { return JSON.parse(raw) as T; } catch { return fallback; }
}

/** Count repeated free-text items case-insensitively, keeping first spelling. */
function tally(items: string[]): { text: string; count: number }[] {
  const map = new Map<string, { text: string; count: number }>();
  for (const raw of items) {
    const t = raw.trim();
    if (!t) continue;
    const k = t.toLowerCase();
    const hit = map.get(k);
    if (hit) hit.count++;
    else map.set(k, { text: t, count: 1 });
  }
  return [...map.values()].sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
}

const CRITERION_LABELS: Record<keyof CriterionAverages, string> = {
  technicalKnowledge: "Technical knowledge",
  communication: "Communication",
  problemSolving: "Problem solving",
  answerDepth: "Answer depth",
  relevance: "Relevance",
  clarity: "Clarity",
};

export async function getDashboardData(userId: string): Promise<DashboardData> {
  const [interviews, resume, profile] = await Promise.all([
    prisma.interview.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        feedback: true,
        questions: { select: { id: true, answer: { select: { id: true } } } },
      },
    }),
    prisma.resume.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { fileName: true, createdAt: true },
    }),
    prisma.candidateProfile.findUnique({ where: { userId }, select: { id: true } }),
  ]);

  type Row = (typeof interviews)[number];

  const list: InterviewListItem[] = interviews.map((i: Row) => {
    const mode = coerceInterviewMode(i.interviewType);
    return {
      id: i.id,
      targetRole: i.targetRole,
      mode,
      modeLabel: MODE_DEFINITIONS[mode].label,
      difficulty: i.difficulty ?? "INTERMEDIATE",
      status: i.status,
      createdAt: i.createdAt.toISOString(),
      completedAt: i.completedAt ? i.completedAt.toISOString() : null,
      durationMinutes: i.durationMinutes,
      questionCount: i.questions.filter((q: { answer: unknown }) => q.answer).length,
      overallScore: i.feedback?.overallScore ?? null,
      reportSource: i.feedback?.source ?? null,
    };
  });

  const completed = interviews.filter((i: Row) => i.feedback);

  const averageScore = completed.length
    ? Math.round(
        completed.reduce((s: number, i: Row) => s + (i.feedback?.overallScore ?? 0), 0) /
          completed.length,
      )
    : null;

  // Oldest first so the chart reads left to right in time.
  const trend = [...completed]
    .reverse()
    .map((i: Row) => ({
      date: (i.completedAt ?? i.createdAt).toISOString(),
      score: i.feedback?.overallScore ?? 0,
      label: `${MODE_DEFINITIONS[coerceInterviewMode(i.interviewType)].label} · ${i.targetRole}`,
    }));

  // Criterion averages across every completed report.
  let criteria: CriterionAverages | null = null;
  const allStrengths: string[] = [];
  const allWeaknesses: string[] = [];
  const allRecs: DashboardData["recommendations"] = [];
  let degraded = false;

  if (completed.length) {
    const sums: Record<string, number> = {};
    const counts: Record<string, number> = {};

    for (const i of completed) {
      const fb = i.feedback!;
      if (fb.source && fb.source !== "ai") degraded = true;

      const cats = safeParse<Partial<CriterionAverages>>(fb.categoriesJson, {});
      for (const key of Object.keys(CRITERION_LABELS) as (keyof CriterionAverages)[]) {
        const v = cats[key];
        if (typeof v === "number" && Number.isFinite(v)) {
          sums[key] = (sums[key] ?? 0) + v;
          counts[key] = (counts[key] ?? 0) + 1;
        }
      }

      allStrengths.push(...safeParse<string[]>(fb.strengthsJson, []));
      allWeaknesses.push(...safeParse<string[]>(fb.weaknessesJson, []));

      const recs = safeParse<InterviewFeedbackData["learningRecommendations"]>(
        fb.learningRecommendationsJson,
        [],
      );
      for (const r of recs) {
        if (r && typeof r === "object" && "concept" in r) {
          allRecs.push({
            concept: String(r.concept ?? ""),
            reason: String(r.reason ?? ""),
            practiceTask: String(r.practiceTask ?? ""),
            priority: String(r.priority ?? "medium"),
          });
        }
      }
    }

    const avg = (k: string) => (counts[k] ? Math.round(sums[k] / counts[k]) : 0);
    criteria = {
      technicalKnowledge: avg("technicalKnowledge"),
      communication: avg("communication"),
      problemSolving: avg("problemSolving"),
      answerDepth: avg("answerDepth"),
      relevance: avg("relevance"),
      clarity: avg("clarity"),
    };
  }

  // A weakness is "recurring" when the criterion has averaged below 60 over at
  // least two completed interviews — one bad interview is not a pattern.
  const recurringWeakAreas =
    criteria && completed.length >= 2
      ? (Object.keys(CRITERION_LABELS) as (keyof CriterionAverages)[])
          .filter((k) => criteria![k] > 0 && criteria![k] < 60)
          .map((k) => ({
            criterion: CRITERION_LABELS[k],
            average: criteria![k],
            interviews: completed.length,
          }))
          .sort((a, b) => a.average - b.average)
      : [];

  // De-duplicate recommendations, highest priority and most repeated first.
  const recSeen = new Map<string, DashboardData["recommendations"][number] & { n: number }>();
  for (const r of allRecs) {
    if (!r.concept) continue;
    const k = r.concept.toLowerCase();
    const hit = recSeen.get(k);
    if (hit) hit.n++;
    else recSeen.set(k, { ...r, n: 1 });
  }
  const priorityRank = { high: 0, medium: 1, low: 2 } as Record<string, number>;
  const recommendations = [...recSeen.values()]
    .sort((a, b) => (priorityRank[a.priority] ?? 1) - (priorityRank[b.priority] ?? 1) || b.n - a.n)
    .slice(0, 6)
    .map(({ n: _n, ...r }) => r);

  return {
    totals: {
      interviews: interviews.length,
      completed: completed.length,
      inProgress: interviews.filter((i: Row) => i.status === "IN_PROGRESS").length,
      questionsAnswered: list.reduce((s, i) => s + i.questionCount, 0),
    },
    averageScore,
    trend,
    criteria,
    strengths: tally(allStrengths).slice(0, 6),
    weaknesses: tally(allWeaknesses).slice(0, 6),
    recurringWeakAreas,
    recommendations,
    recent: list.slice(0, 5),
    resume: resume ? { fileName: resume.fileName, uploadedAt: resume.createdAt.toISOString() } : null,
    hasProfile: !!profile,
    hasDegradedReports: degraded,
  };
}

export async function getInterviewHistory(userId: string): Promise<InterviewListItem[]> {
  const rows = await prisma.interview.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: {
      feedback: { select: { overallScore: true, source: true } },
      questions: { select: { id: true, answer: { select: { id: true } } } },
    },
  });

  type Row = (typeof rows)[number];
  return rows.map((i: Row) => {
    const mode = coerceInterviewMode(i.interviewType);
    return {
      id: i.id,
      targetRole: i.targetRole,
      mode,
      modeLabel: MODE_DEFINITIONS[mode].label,
      difficulty: i.difficulty ?? "INTERMEDIATE",
      status: i.status,
      createdAt: i.createdAt.toISOString(),
      completedAt: i.completedAt ? i.completedAt.toISOString() : null,
      durationMinutes: i.durationMinutes,
      questionCount: i.questions.filter((q: { answer: unknown }) => q.answer).length,
      overallScore: i.feedback?.overallScore ?? null,
      reportSource: i.feedback?.source ?? null,
    };
  });
}

export { CRITERION_LABELS };
