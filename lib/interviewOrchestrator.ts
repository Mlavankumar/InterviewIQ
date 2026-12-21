import { HttpError } from "./apiError";
import { prisma } from "./db";
import { generateMainQuestion } from "./ai/questionGenerator";
import { analyzeAnswer } from "./ai/answerAnalyzer";
import { generateFollowUp } from "./ai/followUpGenerator";
import { generateFeedback } from "./ai/feedbackGenerator";
import { AIError, type AnalysisSource } from "./ai/provider";

import type {
  AnswerResponse,
  CandidateProfileData,
  Competency,
  InterviewPlan,
  InterviewFeedbackData,
  QuestionFeedback,
  LearningRecommendation,
} from "./types";

/*
|--------------------------------------------------------------------------
| Interview limits
|--------------------------------------------------------------------------
*/


/**
 * An `InterviewQuestion` row as loaded by this module (always with its answer
 * relation included). Declared explicitly rather than inferred from the Prisma
 * client so that type-checking does not depend on `prisma generate` having been
 * run, and so the columns this module depends on are stated in one place.
 */
type LoadedQuestion = {
  id: string;
  competency: string;
  type: string;
  text: string;
  reason: string | null;
  orderIndex: number;
  answer: { id: string; text: string; analysisJson: string } | null;
};

export const MAX_FOLLOWUPS_PER_COMPETENCY = 2;
export const DEFAULT_MAX_QUESTIONS = 10;
/** Upper bound accepted by the setup screen and API. */
export const MAX_QUESTIONS_CAP = 25;

/*
|--------------------------------------------------------------------------
| Profile helpers
|--------------------------------------------------------------------------
*/

function profileFromRow(row: {
  name: string | null;
  summary: string | null;
  educationJson: string;
  experienceJson: string;
  skillsJson: string;
  projectsJson: string;
  certsJson: string;
}): CandidateProfileData {
  return {
    name: row.name || "",
    summary: row.summary || "",
    education: JSON.parse(
      row.educationJson || "[]"
    ),
    experience: JSON.parse(
      row.experienceJson || "[]"
    ),
    skills: JSON.parse(
      row.skillsJson || "[]"
    ),
    projects: JSON.parse(
      row.projectsJson || "[]"
    ),
    certifications: JSON.parse(
      row.certsJson || "[]"
    ),
  };
}

function emptyProfile(): CandidateProfileData {
  return {
    name: "",
    summary: "",
    education: [],
    experience: [],
    skills: [],
    projects: [],
    certifications: [],
  };
}


/*
 * --------------------------------------------------------------------------
 * Safe local answer-analysis fallback
 * --------------------------------------------------------------------------
 *
 * The interview must never stop because an AI provider is rate-limited.
 * If the analyzer fails for any reason, we create a small but useful
 * analysis locally so the conversation can continue.
 */
/*
 * `localAnswerAnalysis` was removed.
 *
 * It was a second keyword-matching heuristic (175 lines) duplicating
 * `fallbackAnalysis` in lib/ai/answerAnalyzer.ts. It ran whenever an AI call
 * threw, and its result was stored and displayed as a score with no indication
 * that no model had evaluated the answer.
 *
 * There is now exactly one heuristic path, it lives with the analyzer, and
 * every result it produces is tagged source="heuristic" and surfaced.
 */

/*
|--------------------------------------------------------------------------
| Plan helpers
|--------------------------------------------------------------------------
*/

/*
 * --------------------------------------------------------------------------
 * Question repetition protection
 * --------------------------------------------------------------------------
 */

function normalizeQuestionForComparison(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+#.\-/ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function questionSimilarity(a: string, b: string): number {
  const aWords = new Set(
    normalizeQuestionForComparison(a)
      .split(" ")
      .filter((word) => word.length > 2)
  );
  const bWords = new Set(
    normalizeQuestionForComparison(b)
      .split(" ")
      .filter((word) => word.length > 2)
  );

  if (aWords.size === 0 || bWords.size === 0) {
    return 0;
  }

  const intersection = [...aWords].filter((word) =>
    bWords.has(word)
  ).length;

  const union = new Set([...aWords, ...bWords]).size;
  return union === 0 ? 0 : intersection / union;
}

function isDuplicateOrNearDuplicateQuestion(
  candidate: string,
  previousQuestions: string[]
): boolean {
  const normalizedCandidate =
    normalizeQuestionForComparison(candidate);

  if (!normalizedCandidate) {
    return true;
  }

  return previousQuestions.some((previous) => {
    const normalizedPrevious =
      normalizeQuestionForComparison(previous);

    if (!normalizedPrevious) {
      return false;
    }

    if (normalizedCandidate === normalizedPrevious) {
      return true;
    }

    return questionSimilarity(candidate, previous) >= 0.78;
  });
}

/**
 * Return how many main questions have already been asked
 * for each competency.
 */
function getMainQuestionCounts(
  questions: Array<{
    competency: string;
    type: string;
  }>
): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const question of questions) {
    if (question.type !== "MAIN") {
      continue;
    }

    counts[question.competency] =
      (counts[question.competency] || 0) + 1;
  }

  return counts;
}

/**
 * Return how many total questions have been asked
 * for each competency.
 */
function getQuestionCounts(
  questions: Array<{
    competency: string;
  }>
): Record<string, number> {
  const counts: Record<string, number> = {};

  for (const question of questions) {
    counts[question.competency] =
      (counts[question.competency] || 0) + 1;
  }

  return counts;
}

/**
 * Find the competency by name.
 */
function findCompetency(
  plan: InterviewPlan,
  name: string
): Competency | null {
  return (
    plan.competencies.find(
      (c) => c.name === name
    ) || null
  );
}

/**
 * Select the next competency intelligently.
 *
 * We DON'T simply use:
 *
 * plan.competencies[0]
 * plan.competencies[1]
 * plan.competencies[2]
 *
 * Instead we consider:
 *
 * - target question count
 * - priority
 * - what was just discussed
 * - variety
 *
 * This makes the interview feel less scripted.
 */
function selectNextCompetency(params: {
  plan: InterviewPlan;
  questions: Array<{
    competency: string;
    type: string;
  }>;
  currentCompetency: string | null;
}): Competency | null {
  const {
    plan,
    questions,
    currentCompetency,
  } = params;

  const mainCounts =
    getMainQuestionCounts(
      questions
    );

  const totalCounts =
    getQuestionCounts(
      questions
    );

  /*
   * Competencies that still have planned
   * main-question capacity.
   */
  const available =
    plan.competencies.filter(
      (competency) => {
        const mainCount =
          mainCounts[
            competency.name
          ] || 0;

        return (
          mainCount <
          competency.targetQuestions
        );
      }
    );

  if (available.length === 0) {
    return null;
  }

  /*
   * Avoid immediately asking another main
   * question from the same competency when
   * other areas are available.
   */
  const different =
    available.filter(
      (c) =>
        c.name !== currentCompetency
    );

  const candidates =
    different.length > 0
      ? different
      : available;

  /*
   * Score each competency.
   *
   * High priority gets preference,
   * but question count and variety also matter.
   */
  const scored =
    candidates.map(
      (competency) => {
        const mainCount =
          mainCounts[
            competency.name
          ] || 0;

        const totalCount =
          totalCounts[
            competency.name
          ] || 0;

        let score = 0;

        if (
          competency.priority ===
          "high"
        ) {
          score += 30;
        }

        if (
          competency.priority ===
          "medium"
        ) {
          score += 20;
        }

        if (
          competency.priority ===
          "low"
        ) {
          score += 10;
        }

        /*
         * Give areas that haven't been explored
         * much a boost.
         */
        score += Math.max(
          0,
          10 - totalCount * 3
        );

        /*
         * Competencies that still have more
         * planned questions get a small boost.
         */
        score += Math.max(
          0,
          competency.targetQuestions -
            mainCount
        );

        /*
         * Small deterministic variety factor.
         *
         * We intentionally don't use Math.random()
         * here so server behavior remains predictable.
         */
        score +=
          competency.name.length % 7;

        return {
          competency,
          score,
        };
      }
    );

  scored.sort(
    (a, b) =>
      b.score - a.score
  );

  return (
    scored[0]?.competency ||
    null
  );
}

/*
|--------------------------------------------------------------------------
| Progress helper
|--------------------------------------------------------------------------
*/

/**
 * The number of questions the candidate chose on the setup screen is the
 * limit (main questions + follow-ups). It was previously saved but ignored,
 * so every interview ran to the plan's own total regardless of the choice.
 */
function getEstimatedTotal(
  plan: InterviewPlan,
  chosen?: number | null
): number {
  if (chosen && chosen > 0) {
    return Math.min(chosen, MAX_QUESTIONS_CAP);
  }

  const totalTarget =
    plan.competencies.reduce(
      (sum, competency) =>
        sum +
        competency.targetQuestions,
      0
    );

  return Math.min(
    totalTarget,
    DEFAULT_MAX_QUESTIONS
  );
}

/*
|--------------------------------------------------------------------------
| Start interview
|--------------------------------------------------------------------------
*/

export async function startInterview(
  interviewId: string,
  userId: string
) {
  const interview =
    await prisma.interview.findFirstOrThrow(
      {
        where: {
          id: interviewId,
          userId,
        },
      }
    );

  /*
   * Resume is optional.
   */
  const profileRow =
    await prisma.candidateProfile.findUnique(
      {
        where: { userId },
      }
    );

  const profile =
    profileRow
      ? profileFromRow(profileRow)
      : emptyProfile();

  const plan: InterviewPlan =
    JSON.parse(
      interview.planJson || "{}"
    );

  if (
    !plan.competencies ||
    plan.competencies.length === 0
  ) {
    throw new Error(
      "Interview plan has no competencies"
    );
  }

  /*
   * Choose the first competency.
   *
   * Prefer the highest-priority competency,
   * which is normally project/resume relevant.
   */
  const firstCompetency =
    [...plan.competencies].sort(
      (a, b) => {
        const priority = {
          high: 3,
          medium: 2,
          low: 1,
        };

        return (
          priority[b.priority] -
          priority[a.priority]
        );
      }
    )[0];

  if (!firstCompetency) {
    throw new Error(
      "Interview plan has no valid competencies"
    );
  }

  /*
   * Generate the first question using:
   *
   * - selected role
   * - experience
   * - resume
   * - competency
   */
  const generated =
  await generateMainQuestion({
    targetRole:
      interview.targetRole,

    experienceLevel:
      interview.experienceLevel,

    profile,

    competency:
      firstCompetency,

    previousQuestions: [],

    previousAnswers: [],
  });

  const question =
    await prisma.interviewQuestion.create(
      {
        data: {
          interviewId:
            interview.id,

          competency:
            firstCompetency.name,

          type: "MAIN",

          text:
            generated.question,

          reason:
            generated.reason,

          orderIndex: 1,
        },
      }
    );

  await prisma.interview.update({
    where: {
      id: interview.id,
    },

    data: {
      status: "IN_PROGRESS",

      currentCompetency:
        firstCompetency.name,

      questionNumber: 1,

      mainQuestionsAsked: 1,

      startedAt: new Date(),
    },
  });

  return {
    type: "QUESTION" as const,

    question: {
      id: question.id,
      text: question.text,
      competency:
        question.competency,
      type: "MAIN" as const,
    },

    progress: {
      current: 1,
      estimatedTotal:
        getEstimatedTotal(plan, interview.targetQuestionCount),
    },
  };
}

/*
|--------------------------------------------------------------------------
| Process answer
|--------------------------------------------------------------------------
*/

export async function processAnswer(
  params: {
    interviewId: string;
    userId: string;
    questionId: string;
    answerText: string;
  }
): Promise<AnswerResponse> {
  const {
    interviewId,
    userId,
    questionId,
    answerText,
  } = params;

  /*
   * Load the entire conversation.
   */
  const interview =
    await prisma.interview.findFirstOrThrow(
      {
        where: {
          id: interviewId,
          userId,
        },

        include: {
          questions: {
            include: {
              answer: true,
            },

            orderBy: {
              orderIndex: "asc",
            },
          },
        },
      }
    );

  if (
    interview.status !==
    "IN_PROGRESS"
  ) {
    throw new HttpError(409, "Interview is not in progress");
  }

  /*
   * Find the current question.
   */
  const question =
    interview.questions.find(
      (q: LoadedQuestion) =>
        q.id === questionId
    );

  if (!question) {
    throw new HttpError(400, "Question does not belong to this interview");
  }

  if (question.answer) {
    throw new HttpError(409, "This question has already been answered");
  }

  /*
   * Resume/profile.
   */
  const profileRow =
    await prisma.candidateProfile.findUnique(
      {
        where: { userId },
      }
    );

  const profile =
    profileRow
      ? profileFromRow(profileRow)
      : emptyProfile();

  /*
   * Interview plan.
   */
  const plan: InterviewPlan =
    JSON.parse(
      interview.planJson || "{}"
    );

  /*
   * Analyze the candidate's answer.
   *
   * The analyzer now extracts:
   *
   * - technologies
   * - concepts
   * - interesting details
   * - follow-up topics
   * - missing points
   */
  /*
   * `analyzeAnswer` no longer throws on provider failure: it returns the
   * analysis together with its `source` ("ai" | "mock" | "heuristic").
   *
   * The orchestrator previously wrapped this in a try/catch and substituted its
   * own `localAnswerAnalysis` keyword heuristic, logging only to the server
   * console. The candidate was shown a numeric score with no indication that no
   * model had evaluated their answer. That duplicate fallback is gone; the
   * single heuristic now lives in the analyzer and is always labelled.
   */
  const analysisResult = await analyzeAnswer({
    question: question.text,
    answer: answerText,
    competency: question.competency,
    targetRole: interview.targetRole,
    interviewType: interview.interviewType,
    profile,
  });

  const analysis = analysisResult.analysis;

  /*
   * Save answer + analysis.
   */
  await prisma.interviewAnswer.create(
    {
      data: {
        questionId:
          question.id,

        text:
          answerText,

        analysisJson:
          JSON.stringify({
            ...analysis,
            source: analysisResult.source,
            degradedReason: analysisResult.degradedReason ?? null,
          }),
      },
    }
  );

  /*
   * Current number of questions.
   */
  const currentQuestionNumber =
  interview.questionNumber;

const estimatedTotal =
  getEstimatedTotal(plan, interview.targetQuestionCount);

/*
 * The interview should stop at the plan's
 * estimated total, not at the global 15-question
 * safety limit.
 *
 * This counts BOTH main questions and follow-ups.
 */
const hardLimitReached =
  currentQuestionNumber >=
  estimatedTotal ||
  currentQuestionNumber >=
  MAX_QUESTIONS_CAP;

  /*
   |--------------------------------------------------------------------------
   | STEP 1 — Intelligent follow-up
   |--------------------------------------------------------------------------
   |
   | If the answer contains something worth
   | exploring, continue the conversation.
   |
   */
  const canFollowUp =
    interview.followUpsForCurrent <
      MAX_FOLLOWUPS_PER_COMPETENCY &&
    !hardLimitReached;

  const shouldFollowUp =
    analysis.needsFollowUp &&
    canFollowUp &&
    (
      analysis.recommendedAction ===
        "FOLLOW_UP" ||
      analysis.recommendedAction ===
        "CHALLENGE"
    );

  if (shouldFollowUp) {
    const previousQuestions = interview.questions.map(
      (q: LoadedQuestion) => q.text
    );

    const followUpNumber =
      interview.followUpsForCurrent + 1;

    let followUp = await generateFollowUp({
      targetRole: interview.targetRole,
      competency: question.competency,
      previousQuestion: question.text,
      previousAnswer: answerText,
      analysis,
      profile,
      previousQuestions,
      followUpNumber,
    });

    if (
      isDuplicateOrNearDuplicateQuestion(
        followUp.question,
        previousQuestions
      )
    ) {
      console.warn(
        "Generated follow-up was a duplicate. Requesting an alternative."
      );

      const firstGeneratedQuestion =
        followUp.question;

      followUp = await generateFollowUp({
        targetRole: interview.targetRole,
        competency: question.competency,
        previousQuestion: firstGeneratedQuestion,
        previousAnswer: answerText,
        analysis,
        profile,
        previousQuestions: [
          ...previousQuestions,
          firstGeneratedQuestion,
        ],
        followUpNumber: followUpNumber + 1,
      });
    }

    if (
      !isDuplicateOrNearDuplicateQuestion(
        followUp.question,
        previousQuestions
      )
    ) {
      const nextOrder =
        currentQuestionNumber + 1;

      const newQuestion =
        await prisma.interviewQuestion.create({
          data: {
            interviewId: interview.id,
            competency: question.competency,
            type: "FOLLOW_UP",
            text: followUp.question,
            reason: followUp.reason,
            orderIndex: nextOrder,
          },
        });

      await prisma.interview.update({
        where: {
          id: interview.id,
        },
        data: {
          questionNumber: {
            increment: 1,
          },
          followUpsAsked: {
            increment: 1,
          },
          followUpsForCurrent: {
            increment: 1,
          },
        },
      });

      return {
        type: "FOLLOW_UP",
        question: {
          id: newQuestion.id,
          text: newQuestion.text,
          competency: newQuestion.competency,
          type: "FOLLOW_UP",
        },
        progress: {
          current: nextOrder,
          estimatedTotal: getEstimatedTotal(plan, interview.targetQuestionCount),
        },
        analysisSource: analysisResult.source,
        degradedReason: analysisResult.degradedReason ?? null,
      };
    }

    console.warn(
      "Could not generate a unique follow-up. Switching to a new topic."
    );
  }

  /*
   |--------------------------------------------------------------------------
   | STEP 2 — Choose a different area
   |--------------------------------------------------------------------------
   |
   | If we don't need another follow-up,
   | don't blindly move to the next item in
   | the plan.
   |
   | Select another relevant competency with
   | controlled variety.
   |
   */
  const upcoming =
    selectNextCompetency({
      plan,

      questions:
        interview.questions.map(
          (q: LoadedQuestion) => ({
            competency:
              q.competency,

            type:
              q.type,
          })
        ),

      currentCompetency:
        question.competency,
    });

  /*
   |--------------------------------------------------------------------------
   | STEP 3 — More main questions
   |--------------------------------------------------------------------------
   */

  if (
    upcoming &&
    !hardLimitReached
  ) {
   const previousQuestions = interview.questions.map(
  (q: LoadedQuestion) => q.text
);

const previousAnswers = interview.questions
  .filter((q: LoadedQuestion) => q.answer)
  .map((q: LoadedQuestion) => q.answer!.text);

let generated = await generateMainQuestion({
  targetRole: interview.targetRole,
  experienceLevel: interview.experienceLevel,
  profile,
  competency: upcoming,
  previousQuestions,
  previousAnswers,
});

    if (
      isDuplicateOrNearDuplicateQuestion(
        generated.question,
        previousQuestions
      )
    ) {
      console.warn(
        "Generated main question was a duplicate. Requesting an alternative."
      );

      generated = await generateMainQuestion({
        targetRole: interview.targetRole,
        experienceLevel: interview.experienceLevel,
        profile,
        competency: upcoming,
        previousQuestions: [
          ...previousQuestions,
          generated.question,
        ],
        previousAnswers,
      });
    }

    const nextOrder =
      currentQuestionNumber + 1;

    const newQuestion =
      await prisma.interviewQuestion.create(
        {
          data: {
            interviewId:
              interview.id,

            competency:
              upcoming.name,

            type:
              "MAIN",

            text:
              generated.question,

            reason:
              generated.reason,

            orderIndex:
              nextOrder,
          },
        }
      );

    await prisma.interview.update({
      where: {
        id: interview.id,
      },

      data: {
        currentCompetency:
          upcoming.name,

        questionNumber: {
          increment: 1,
        },

        mainQuestionsAsked: {
          increment: 1,
        },

        /*
         * Reset follow-ups because we
         * changed topics.
         */
        followUpsForCurrent: 0,
      },
    });

    return {
      type: "NEXT_QUESTION",

      question: {
        id:
          newQuestion.id,

        text:
          newQuestion.text,

        competency:
          newQuestion.competency,

        type:
          "MAIN",
      },

      progress: {
        current:
          nextOrder,

        estimatedTotal:
          getEstimatedTotal(
            plan,
            interview.targetQuestionCount
          ),
      },

      analysisSource: analysisResult.source,
      degradedReason: analysisResult.degradedReason ?? null,
    };
  }

  /*
   |--------------------------------------------------------------------------
   | STEP 4 — Interview complete
   |--------------------------------------------------------------------------
   */

  const coveredCompetencies: string[] =
    [
      ...new Set<string>(
        interview.questions.map(
          (q: LoadedQuestion) => q.competency
        )
      ),
    ];

  /*
   * Also include the current competency.
   */
  if (
    !coveredCompetencies.includes(
      question.competency
    )
  ) {
    coveredCompetencies.push(
      question.competency
    );
  }

  await completeInterviewInternal(
    interview.id,
    coveredCompetencies
  );

  return {
    type: "COMPLETED",

    interviewId:
      interview.id,
    analysisSource: analysisResult.source,
    degradedReason: analysisResult.degradedReason ?? null,
  };
}

/*
|--------------------------------------------------------------------------
| Complete interview
|--------------------------------------------------------------------------
*/

async function completeInterviewInternal(
  interviewId: string,
  coveredCompetencies: string[]
) {
  await prisma.interview.update({
    where: {
      id: interviewId,
    },

    data: {
      status: "COMPLETED",

      completedAt:
        new Date(),

      competenciesCoveredJson:
        JSON.stringify(
          coveredCompetencies
        ),
    },
  });
}

/*
|--------------------------------------------------------------------------
| Feedback
|--------------------------------------------------------------------------
*/

/**
 * Build useful feedback locally when the AI provider is unavailable.
 *
 * This is intentionally based on the actual interview transcript and
 * saved answer analysis. It does NOT invent achievements or technologies.
 */
function buildLocalFeedback(params: {
  transcript: Array<{
    question: string;
    competency: string;
    answer: string;
    analysis: any;
  }>;
}): InterviewFeedbackData {
  const { transcript } = params;

  if (transcript.length === 0) {
    return {
      overallScore: 0,

      categories: {
        technicalKnowledge: 0,
        communication: 0,
        problemSolving: 0,
        answerDepth: 0,
        relevance: 0,
        clarity: 0,
      },

      strengths: [
        "No answered questions were available for evaluation.",
      ],

      weaknesses: [
        "Complete an interview so that your technical responses can be evaluated.",
      ],

      questionFeedback: [],

      learningRecommendations: [
        {
          category: "Interview preparation",
          priority: "high",
          concept: "Complete a full interview",
          reason:
            "No answers were recorded, so there is nothing to analyse yet.",
          practiceTask:
            "Start an interview and answer every question before ending the session.",
          nextInterviewGoal: "Finish one complete interview.",
        },
      ],
    };
  }

  // --------------------------------------------------------------------------
  // Collect scores from the saved answer analyses.
  // --------------------------------------------------------------------------

  const getScore = (
    analysis: any,
    key: string
  ): number | null => {
    const value = Number(analysis?.[key]);

    if (!Number.isFinite(value)) {
      return null;
    }

    // Stored analyses are on the product's 0-100 scale.
    return Math.max(0, Math.min(100, value));
  };

  const technicalScores: number[] = [];
  const relevanceScores: number[] = [];
  const depthScores: number[] = [];
  const clarityScores: number[] = [];
  const specificityScores: number[] = [];
  const overallScores: number[] = [];

  const questionFeedback: QuestionFeedback[] = [];

  const strengths = new Set<string>();
  const weaknesses = new Set<string>();
  const recommendations = new Set<string>();

  // --------------------------------------------------------------------------
  // Analyze every answered question.
  // --------------------------------------------------------------------------

  for (const turn of transcript) {
    const analysis = turn.analysis || {};

    const overall =
      getScore(analysis, "overallScore");

    const technical =
      getScore(
        analysis,
        "technicalCorrectness"
      );

    const relevance =
      getScore(
        analysis,
        "relevance"
      );

    const depth =
      getScore(
        analysis,
        "depth"
      );

    const clarity =
      getScore(
        analysis,
        "clarity"
      );

    const specificity =
      getScore(
        analysis,
        "specificity"
      );

    if (overall !== null) {
      overallScores.push(overall);
    }

    if (technical !== null) {
      technicalScores.push(technical);
    }

    if (relevance !== null) {
      relevanceScores.push(relevance);
    }

    if (depth !== null) {
      depthScores.push(depth);
    }

    if (clarity !== null) {
      clarityScores.push(clarity);
    }

    if (specificity !== null) {
      specificityScores.push(specificity);
    }

    // ------------------------------------------------------------------------
    // Strengths from saved analysis
    // ------------------------------------------------------------------------

    if (
      Array.isArray(
        analysis.strengths
      )
    ) {
      for (const strength of analysis.strengths) {
        if (
          typeof strength ===
            "string" &&
          strength.trim()
        ) {
          strengths.add(
            strength.trim()
          );
        }
      }
    }

    // ------------------------------------------------------------------------
    // Weaknesses from saved analysis
    // ------------------------------------------------------------------------

    if (
      Array.isArray(
        analysis.missingPoints
      )
    ) {
      for (const missing of analysis.missingPoints) {
        if (
          typeof missing ===
            "string" &&
          missing.trim()
        ) {
          weaknesses.add(
            missing.trim()
          );
        }
      }
    }

    if (
      Array.isArray(
        analysis.technicalIssues
      )
    ) {
      for (const issue of analysis.technicalIssues) {
        if (
          typeof issue ===
            "string" &&
          issue.trim()
        ) {
          weaknesses.add(
            issue.trim()
          );
        }
      }
    }

    // ------------------------------------------------------------------------
    // Recommendations based on weaker dimensions.
    // ------------------------------------------------------------------------

    if (
      depth !== null &&
      depth < 70
    ) {
      recommendations.add(
        "Practice giving deeper technical explanations instead of only describing the high-level approach."
      );
    }

    if (
      specificity !== null &&
      specificity < 70
    ) {
      recommendations.add(
        "Use concrete implementation details, examples, metrics, and technical decisions in your answers."
      );
    }

    if (
      clarity !== null &&
      clarity < 70
    ) {
      recommendations.add(
        "Structure answers clearly: explain the situation, your approach, the technical reasoning, and the result."
      );
    }

    if (
      technical !== null &&
      technical < 70
    ) {
      recommendations.add(
        "Review the technical concepts and technologies discussed during the interview."
      );
    }

    if (
      relevance !== null &&
      relevance < 70
    ) {
      recommendations.add(
        "Keep answers focused on the question and connect your experience directly to the target role."
      );
    }

    // ------------------------------------------------------------------------
    // Per-question feedback
    // ------------------------------------------------------------------------

    const questionScore =
      overall ??
      technical ??
      relevance ??
      depth ??
      clarity ??
      specificity ??
      60;

    let feedbackText =
      "The answer addressed the question.";

    if (
      questionScore >= 80
    ) {
      feedbackText =
        "Strong response with good technical detail and reasoning.";
    } else if (
      questionScore >= 70
    ) {
      feedbackText =
        "Good response. Adding a little more technical depth or specificity would make it stronger.";
    } else if (
      questionScore >= 50
    ) {
      feedbackText =
        "The response was relevant, but it would benefit from more concrete technical details and reasoning.";
    } else {
      feedbackText =
        "The response needs more specificity, technical explanation, and direct connection to the question.";
    }

    if (
      Array.isArray(
        analysis.missingPoints
      ) &&
      analysis.missingPoints.length > 0
    ) {
      const missing =
        analysis.missingPoints
          .slice(0, 2)
          .filter(
            (item: unknown) =>
              typeof item ===
              "string"
          )
          .join("; ");

      if (missing) {
        feedbackText +=
          ` Focus areas: ${missing}.`;
      }
    }

    const asStrings = (v: unknown): string[] =>
      Array.isArray(v)
        ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "")
        : [];

    questionFeedback.push({
      question: turn.question,
      answer: typeof turn.answer === "string" ? turn.answer : "",
      score: Math.round(questionScore),
      whatWasGood: asStrings(analysis.strengths).slice(0, 6),
      whatWasMissing: asStrings(analysis.missingPoints).slice(0, 6),
      technicalIssues: asStrings(analysis.technicalIssues).slice(0, 6),
      // Deliberately empty: a keyword heuristic cannot write a reference answer,
      // and inventing one would misrepresent a degraded report as a real
      // evaluation. The UI shows a notice instead.
      betterAnswer: "",
      howToImprove: [feedbackText],
      practiceTask: "",
    });
  }

  // --------------------------------------------------------------------------
  // Average helper
  // --------------------------------------------------------------------------

  const average = (
    values: number[],
    fallback = 60
  ): number => {
    if (values.length === 0) {
      return fallback;
    }

    const total = values.reduce(
      (sum, value) =>
        sum + value,
      0
    );

    return (
      Math.round(
        total / values.length
      )
    );
  };

  // --------------------------------------------------------------------------
  // Category scores
  // --------------------------------------------------------------------------

  const technicalScore =
    average(
      technicalScores
    );

  const relevanceScore =
    average(
      relevanceScores
    );

  const depthScore =
    average(
      depthScores
    );

  const clarityScore =
    average(
      clarityScores
    );

  const specificityScore =
    average(
      specificityScores
    );

  const overallScore =
    average(
      overallScores,
      average([
        technicalScore,
        relevanceScore,
        depthScore,
        clarityScore,
        specificityScore,
      ])
    );

  // --------------------------------------------------------------------------
  // Add useful generic strengths when the analysis didn't provide enough.
  // --------------------------------------------------------------------------

  if (
    technicalScore >= 70
  ) {
    strengths.add(
      "Demonstrated a reasonable level of technical understanding."
    );
  }

  if (
    relevanceScore >= 70
  ) {
    strengths.add(
      "Answers were generally relevant to the interview questions."
    );
  }

  if (
    specificityScore >= 70
  ) {
    strengths.add(
      "Provided concrete technical or implementation details."
    );
  }

  if (
    depthScore >= 70
  ) {
    strengths.add(
      "Showed useful technical depth in several responses."
    );
  }

  if (
    clarityScore >= 70
  ) {
    strengths.add(
      "Communicated technical ideas with reasonable clarity."
    );
  }

  // --------------------------------------------------------------------------
  // Add useful weaknesses when the analysis didn't provide enough.
  // --------------------------------------------------------------------------

  if (
    depthScore < 70
  ) {
    weaknesses.add(
      "Some answers could go deeper into the technical reasoning behind your approach."
    );
  }

  if (
    specificityScore < 70
  ) {
    weaknesses.add(
      "Some responses would be stronger with specific implementation details, examples, or measurable results."
    );
  }

  if (
    clarityScore < 70
  ) {
    weaknesses.add(
      "Some answers could be structured more clearly."
    );
  }

  if (
    strengths.size === 0
  ) {
    strengths.add(
      "You completed the interview and provided responses across the evaluated areas."
    );
  }

  if (
    weaknesses.size === 0
  ) {
    weaknesses.add(
      "Continue practicing concise, technically specific interview answers."
    );
  }

  if (
    recommendations.size === 0
  ) {
    recommendations.add(
      "Continue practicing project-based technical interview questions."
    );

    recommendations.add(
      "For each project, prepare the architecture, technologies used, technical challenges, decisions, and results."
    );
  }

  return {
    overallScore,

    categories: {
      technicalKnowledge: technicalScore,
      communication: clarityScore,
      problemSolving: depthScore,
      answerDepth: depthScore,
      relevance: relevanceScore,
      clarity: clarityScore,
    },

    strengths:
      Array.from(
        strengths
      ).slice(0, 8),

    weaknesses:
      Array.from(
        weaknesses
      ).slice(0, 8),

    questionFeedback,

    learningRecommendations: Array.from(recommendations)
      .slice(0, 8)
      .map(
        (concept): LearningRecommendation => ({
          category: "Recommended practice",
          priority: "medium",
          concept,
          reason:
            "Derived from recurring gaps across the answers in this interview.",
          practiceTask: concept,
          nextInterviewGoal:
            "Be able to explain this topic with a concrete example.",
        }),
      ),
  };
}

/*
|--------------------------------------------------------------------------
| Ensure feedback exists
|--------------------------------------------------------------------------
*/

export async function ensureFeedback(
  interviewId: string,
  userId: string
) {
  /*
   * Don't regenerate feedback if it already exists.
   */
  const existing =
    await prisma.interviewFeedback.findUnique(
      {
        where: {
          interviewId,
        },
      }
    );

  if (existing) {
    return existing;
  }

  /*
   * Load interview and complete conversation.
   */
  const interview =
    await prisma.interview.findFirstOrThrow(
      {
        where: {
          id: interviewId,
          userId,
        },

        include: {
          questions: {
            include: {
              answer: true,
            },

            orderBy: {
              orderIndex: "asc",
            },
          },
        },
      }
    );

  /*
   * Resume/profile.
   */
  const profileRow =
    await prisma.candidateProfile.findUnique(
      {
        where: {
          userId,
        },
      }
    );

  const profile =
    profileRow
      ? profileFromRow(profileRow)
      : emptyProfile();

  /*
   * Build complete transcript from the actual
   * saved interview answers.
   */
  const transcript =
    interview.questions
      .filter(
        (q: LoadedQuestion) => q.answer
      )
      .map((q: LoadedQuestion) => ({
        question:
          q.text,

        competency:
          q.competency,

        answer:
          q.answer!.text,

        analysis:
          JSON.parse(
            q.answer!.analysisJson
          ),
      }));

  let feedback: InterviewFeedbackData;

  /*
   * Report provenance.
   *
   * A report assembled by `buildLocalFeedback` is arithmetic over already-stored
   * per-answer analyses. It contains no model-written reference answers and no
   * model-identified misconceptions. It must never be presented as an AI
   * evaluation, so the source is persisted with the report and shown in the UI.
   */
  let feedbackSource: AnalysisSource = "ai";
  let feedbackDegradedReason: string | null = null;

  if (process.env.AI_PROVIDER === "mock") {
    feedback = buildLocalFeedback({ transcript });
    feedbackSource = "mock";
    feedbackDegradedReason =
      "AI_PROVIDER is set to mock. This report was computed locally, not written by a model.";
  } else {
    try {
      feedback = await generateFeedback({
        targetRole: interview.targetRole,
        experienceLevel: interview.experienceLevel,
        profile,
        transcript,
      });
    } catch (error) {
      const e =
        error instanceof AIError ? error : new AIError("UNKNOWN", String(error));

      console.error(
        `[ensureFeedback] AI report generation failed (${e.kind}):`,
        e.message,
      );

      // The interview still produces a report — but a labelled one.
      feedback = buildLocalFeedback({ transcript });
      feedbackSource = "heuristic";
      feedbackDegradedReason = `${e.userMessage} This report was assembled locally from the stored per-answer analyses; it does not include model-written reference answers.`;
    }
  }

  /*
   * Persist feedback.
   *
   * The next time the feedback page is opened,
   * the saved report will be returned directly.
   */
  return prisma.interviewFeedback.upsert({
  where: {
    interviewId: interview.id,
  },

  update: {},

  create: {
    interviewId: interview.id,

    overallScore: feedback.overallScore,

    categoriesJson: JSON.stringify(
      feedback.categories
    ),

    strengthsJson: JSON.stringify(
      feedback.strengths
    ),

    weaknessesJson: JSON.stringify(
      feedback.weaknesses
    ),

    questionFeedbackJson: JSON.stringify(
      feedback.questionFeedback
    ),

    learningRecommendationsJson: JSON.stringify(
      feedback.learningRecommendations
    ),

    source: feedbackSource,
    degradedReason: feedbackDegradedReason,
  },
});
}