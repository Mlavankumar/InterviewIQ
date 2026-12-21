/**
 * Runtime validation for every structured AI response.
 *
 * Why this exists
 * ---------------
 * `completeStructured<T>()` previously cast parsed JSON straight to `T` with no
 * runtime check. A model that returned a plausible-looking object with a wrong
 * enum value, a score of 150, or a missing array would flow unchecked into the
 * interview state machine and the database.
 *
 * Master prompt PART 8: "Use structured JSON output validated with Zod."
 * Master prompt PART 13: "Validate model output before storing or rendering it."
 *
 * Every schema here is permissive about *extra* keys (models add commentary
 * fields) but strict about the keys the application actually reads.
 */
import { z } from "zod";

/** Scores are 0-100 everywhere in the product. Clamp rather than reject: a
 *  model returning 105 is a formatting slip, not a reason to fail an interview. */
const score = z
  .number()
  .finite()
  .transform((n) => Math.max(0, Math.min(100, Math.round(n))));

/** Models frequently return `null` or a bare string where an array is expected. */
const stringArray = z
  .union([z.array(z.unknown()), z.string(), z.null(), z.undefined()])
  .transform((v): string[] => {
    if (v === null || v === undefined) return [];
    if (typeof v === "string") return v.trim() ? [v.trim()] : [];
    return v
      .filter((x): x is string => typeof x === "string")
      .map((s) => s.trim())
      .filter(Boolean);
  });

const looseString = z
  .union([z.string(), z.number(), z.null(), z.undefined()])
  .transform((v) => (v === null || v === undefined ? "" : String(v).trim()));

// ===== Candidate profile (resume parsing) =====

export const experienceEntrySchema = z.object({
  company: looseString,
  title: looseString,
  duration: looseString,
  responsibilities: stringArray,
  achievements: stringArray,
});

export const projectEntrySchema = z.object({
  name: looseString,
  description: looseString,
  technologies: stringArray,
  impact: stringArray,
});

export const candidateProfileSchema = z.object({
  name: looseString,
  summary: looseString,
  education: stringArray,
  experience: z.array(experienceEntrySchema).catch([]),
  skills: stringArray,
  projects: z.array(projectEntrySchema).catch([]),
  certifications: stringArray,
});

// ===== Interview plan =====

export const competencySchema = z.object({
  name: z.string().min(1),
  priority: z.enum(["high", "medium", "low"]).catch("medium"),
  targetQuestions: z.number().int().min(1).max(20).catch(2),
  evaluationCriteria: stringArray,
});

export const interviewPlanSchema = z.object({
  competencies: z.array(competencySchema).min(1),
});

// ===== Generated question =====

export const generatedQuestionSchema = z.object({
  question: z.string().min(1),
  competency: looseString,
  type: z.enum(["MAIN", "FOLLOW_UP"]).catch("MAIN"),
  reason: looseString,
});

// ===== Answer analysis =====

/**
 * `recommendedAction` drives the interview state machine. An invalid value here
 * previously flowed through as a plain `string` (TS error in the orchestrator)
 * and could put the engine in an unreachable branch. Unknown values collapse to
 * the safe default: move on rather than loop.
 */
export const answerAnalysisSchema = z.object({
  overallScore: score,
  technicalCorrectness: score,
  relevance: score,
  depth: score,
  clarity: score,
  specificity: score,
  strengths: stringArray,
  missingPoints: stringArray,
  technicalIssues: stringArray,
  technologiesMentioned: stringArray.optional(),
  conceptsMentioned: stringArray.optional(),
  interestingDetails: stringArray.optional(),
  followUpTopics: stringArray.optional(),
  needsFollowUp: z.coerce.boolean().catch(false),
  followUpReason: looseString,
  recommendedAction: z
    .enum(["FOLLOW_UP", "NEXT_COMPETENCY", "CHALLENGE"])
    .catch("NEXT_COMPETENCY"),
  /** Set by the application, never by the model. See `AnalysisSource`. */
  evidence: stringArray.optional(),
});

// ===== Interview feedback / report =====

export const questionFeedbackSchema = z.object({
  question: looseString,
  answer: looseString,
  score: score,
  whatWasGood: stringArray,
  whatWasMissing: stringArray,
  technicalIssues: stringArray,
  betterAnswer: looseString,
  howToImprove: stringArray,
  practiceTask: looseString,
});

export const learningRecommendationSchema = z.object({
  category: looseString,
  priority: z.enum(["high", "medium", "low"]).catch("medium"),
  concept: looseString,
  reason: looseString,
  practiceTask: looseString,
  nextInterviewGoal: looseString,
});

export const interviewFeedbackSchema = z.object({
  overallScore: score,
  categories: z.object({
    technicalKnowledge: score,
    communication: score,
    problemSolving: score,
    answerDepth: score,
    relevance: score,
    clarity: score,
  }),
  strengths: stringArray,
  weaknesses: stringArray,
  questionFeedback: z.array(questionFeedbackSchema).catch([]),
  learningRecommendations: z.array(learningRecommendationSchema).catch([]),
});

// ===== Job description analysis =====

export const jobDescriptionAnalysisSchema = z.object({
  requiredSkills: stringArray,
  preferredSkills: stringArray,
  responsibilities: stringArray,
  seniority: looseString,
});

export type CandidateProfileParsed = z.infer<typeof candidateProfileSchema>;
export type InterviewPlanParsed = z.infer<typeof interviewPlanSchema>;
export type GeneratedQuestionParsed = z.infer<typeof generatedQuestionSchema>;
export type AnswerAnalysisParsed = z.infer<typeof answerAnalysisSchema>;
export type InterviewFeedbackParsed = z.infer<typeof interviewFeedbackSchema>;
