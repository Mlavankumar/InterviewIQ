/**
 * Interview modes and their evaluation rubrics.
 *
 * Why this exists
 * ---------------
 * The original code had a single `interviewType: string` validated as
 * `z.string().min(1)` — any string passed — and the UI hardcoded the single
 * value `'AI Mock Interview'`. The five modes described in the product spec
 * existed only as prose.
 *
 * It also used one evaluation rubric for every mode, so an HR answer was graded
 * on "technical correctness" and a technical answer was graded on the same
 * weights as a behavioural one.
 *
 * Master prompt PART 6 (modes), PART 8 ("Different interview modes should use
 * different evaluation rubrics").
 */

export const INTERVIEW_MODES = [
  "TECHNICAL",
  "HR",
  "RESUME_BASED",
  "PROJECT_DEEP_DIVE",
  "MIXED",
] as const;

export type InterviewMode = (typeof INTERVIEW_MODES)[number];

export const DIFFICULTIES = ["BEGINNER", "INTERMEDIATE", "ADVANCED"] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

/**
 * The five scoring dimensions required by the product spec. Every mode scores
 * all five — only the *weights* differ, so an overall score stays comparable
 * across modes while still reflecting what each mode is actually testing.
 */
export interface RubricWeights {
  technicalAccuracy: number;
  conceptualUnderstanding: number;
  depthOfExplanation: number;
  relevance: number;
  communicationClarity: number;
}

export interface ModeDefinition {
  id: InterviewMode;
  label: string;
  description: string;
  /** Shown on the configuration screen. */
  focus: string[];
  /** Weights sum to 1. */
  weights: RubricWeights;
  /** Injected into the analysis prompt so the model grades on the right axis. */
  rubricGuidance: string;
  /** Whether the mode requires an uploaded resume to be meaningful. */
  requiresResume: boolean;
}

export const MODE_DEFINITIONS: Record<InterviewMode, ModeDefinition> = {
  TECHNICAL: {
    id: "TECHNICAL",
    label: "Technical Interview",
    description:
      "Role-relevant technical questioning on fundamentals, implementation and reasoning.",
    focus: ["Core concepts", "Implementation detail", "Trade-off reasoning", "Correctness"],
    weights: {
      technicalAccuracy: 0.35,
      conceptualUnderstanding: 0.25,
      depthOfExplanation: 0.2,
      relevance: 0.1,
      communicationClarity: 0.1,
    },
    rubricGuidance: `This is a TECHNICAL interview. Weight correctness and implementation knowledge most heavily.
- Penalise factually incorrect statements clearly; note exactly which claim is wrong and why.
- Reward precise mechanism-level explanation over vocabulary.
- A confident answer using the right words with no mechanism is NOT a strong answer.
- Reward reasoning about trade-offs, complexity and failure modes.`,
    requiresResume: false,
  },

  HR: {
    id: "HR",
    label: "HR Interview",
    description:
      "Behavioural and motivational questioning on experience, teamwork and self-awareness.",
    focus: ["Structure", "Concrete examples", "Self-awareness", "Motivation"],
    weights: {
      technicalAccuracy: 0.05,
      conceptualUnderstanding: 0.15,
      depthOfExplanation: 0.2,
      relevance: 0.3,
      communicationClarity: 0.3,
    },
    rubricGuidance: `This is an HR / behavioural interview. Do NOT grade technical correctness.
- Reward concrete, specific examples over general statements of intent.
- Reward a clear structure (situation, action, outcome) without demanding a named framework.
- Reward genuine self-awareness, including honestly described mistakes.
- Penalise answers that never actually address the question asked.
- Do NOT penalise an answer for lacking technical depth — that is not what this mode tests.`,
    requiresResume: false,
  },

  RESUME_BASED: {
    id: "RESUME_BASED",
    label: "Resume-Based Interview",
    description:
      "Questions drawn strictly from claims the candidate makes on their own resume.",
    focus: ["Claim verification", "Depth behind listed skills", "Honest scoping"],
    weights: {
      technicalAccuracy: 0.25,
      conceptualUnderstanding: 0.25,
      depthOfExplanation: 0.25,
      relevance: 0.15,
      communicationClarity: 0.1,
    },
    rubricGuidance: `This is a RESUME-BASED interview. Every question traces to a claim the candidate made.
- The central question is whether the candidate genuinely understands what they claimed.
- Reward answers that show real ownership and first-hand detail.
- Treat vagueness about the candidate's OWN listed work as a significant weakness.
- Note explicitly when an answer suggests a listed skill is weaker than claimed.
- Never assert the candidate lied; report only the gap between the claim and the explanation.`,
    requiresResume: true,
  },

  PROJECT_DEEP_DIVE: {
    id: "PROJECT_DEEP_DIVE",
    label: "Project Deep-Dive",
    description:
      "Sustained questioning on the architecture and decisions behind one project.",
    focus: ["Architecture", "Decisions", "Trade-offs", "Ownership", "Outcomes"],
    weights: {
      technicalAccuracy: 0.25,
      conceptualUnderstanding: 0.2,
      depthOfExplanation: 0.3,
      relevance: 0.1,
      communicationClarity: 0.15,
    },
    rubricGuidance: `This is a PROJECT DEEP-DIVE. Depth and ownership matter most.
- Reward architectural understanding: how components interact and why.
- Reward explicit justification of decisions against named alternatives.
- Probe for the candidate's personal contribution versus the team's.
- Reward awareness of what did not work and what they would change.
- Penalise descriptions that stay at feature-list level with no engineering substance.`,
    requiresResume: true,
  },

  MIXED: {
    id: "MIXED",
    label: "Mixed Interview",
    description:
      "A realistic blend of technical, resume and behavioural questioning.",
    focus: ["Breadth", "Technical and behavioural balance", "Realistic flow"],
    weights: {
      technicalAccuracy: 0.22,
      conceptualUnderstanding: 0.22,
      depthOfExplanation: 0.22,
      relevance: 0.17,
      communicationClarity: 0.17,
    },
    rubricGuidance: `This is a MIXED interview covering technical, resume and behavioural ground.
- Grade each answer against what ITS OWN question was testing, not a single fixed axis.
- For a behavioural question, do not grade technical correctness.
- For a technical question, do not reward structure in place of correctness.`,
    requiresResume: false,
  },
};

export function isInterviewMode(v: unknown): v is InterviewMode {
  return typeof v === "string" && (INTERVIEW_MODES as readonly string[]).includes(v);
}

export function isDifficulty(v: unknown): v is Difficulty {
  return typeof v === "string" && (DIFFICULTIES as readonly string[]).includes(v);
}

/** Tolerant mapping for legacy rows written before modes were constrained. */
export function coerceInterviewMode(v: unknown): InterviewMode {
  if (isInterviewMode(v)) return v;
  const s = String(v ?? "").toLowerCase();
  if (s.includes("hr") || s.includes("behavio")) return "HR";
  if (s.includes("project")) return "PROJECT_DEEP_DIVE";
  if (s.includes("resume")) return "RESUME_BASED";
  if (s.includes("mixed")) return "MIXED";
  return "TECHNICAL";
}

export function modeDefinition(v: unknown): ModeDefinition {
  return MODE_DEFINITIONS[coerceInterviewMode(v)];
}

/**
 * Combine the five criterion scores into one 0-100 answer score using the
 * mode's weights.
 *
 * This is deliberately computed in application code rather than taken from the
 * model. Master prompt PART 8: "Do not blindly trust AI-generated scores… use
 * explicit scoring rubrics… and consistent aggregation."
 */
export function weightedScore(
  mode: InterviewMode,
  scores: {
    technicalAccuracy: number;
    conceptualUnderstanding: number;
    depthOfExplanation: number;
    relevance: number;
    communicationClarity: number;
  },
): number {
  const w = MODE_DEFINITIONS[mode].weights;
  const total =
    scores.technicalAccuracy * w.technicalAccuracy +
    scores.conceptualUnderstanding * w.conceptualUnderstanding +
    scores.depthOfExplanation * w.depthOfExplanation +
    scores.relevance * w.relevance +
    scores.communicationClarity * w.communicationClarity;
  return Math.max(0, Math.min(100, Math.round(total)));
}

// ===== Role presets =====

export interface RolePreset {
  id: string;
  label: string;
  /** Competency names seeded into the interview plan. */
  competencies: string[];
  /** Extra emphasis appended to question generation for this role. */
  emphasis: string;
}

export const ROLE_PRESETS: RolePreset[] = [
  {
    id: "software-engineer",
    label: "Software Engineer",
    competencies: ["Data structures & algorithms", "Language fundamentals", "System design basics", "Testing & debugging", "Version control & collaboration"],
    emphasis: "General engineering breadth, correctness and problem decomposition.",
  },
  {
    id: "frontend-developer",
    label: "Frontend Developer",
    competencies: ["JavaScript & TypeScript", "React rendering model", "CSS & layout", "Browser performance", "Accessibility", "State management"],
    emphasis: "Rendering behaviour, component design, performance and accessibility.",
  },
  {
    id: "backend-developer",
    label: "Backend Developer",
    competencies: ["API design", "Databases & indexing", "Concurrency", "Caching", "Authentication & authorization", "Reliability"],
    emphasis: "Data modelling, API contracts, failure handling and scaling.",
  },
  {
    id: "full-stack-developer",
    label: "Full Stack Developer",
    competencies: ["Frontend fundamentals", "API design", "Databases", "Authentication", "Deployment", "End-to-end debugging"],
    emphasis: "Breadth across the stack and how the layers fit together.",
  },
  {
    id: "machine-learning-engineer",
    label: "Machine Learning Engineer",
    competencies: ["ML fundamentals", "Feature engineering", "Model selection & evaluation", "Overfitting & regularization", "Data pipelines", "Model deployment"],
    emphasis: "Algorithm choice justification, evaluation metrics and data handling.",
  },
  {
    id: "data-analyst",
    label: "Data Analyst",
    competencies: ["SQL", "Data cleaning", "Statistics fundamentals", "Visualization", "Business metrics", "Reporting"],
    emphasis: "Query construction, statistical reasoning and communicating findings.",
  },
  {
    id: "data-scientist",
    label: "Data Scientist",
    competencies: ["Statistics & inference", "Experiment design", "Machine learning", "SQL & data wrangling", "Communication of results"],
    emphasis: "Experimental rigour, inference and translating analysis into decisions.",
  },
  {
    id: "ai-engineer",
    label: "AI Engineer",
    competencies: ["LLM fundamentals", "Prompt & context design", "Retrieval systems", "Evaluation of generative output", "Latency & cost", "Safety & failure modes"],
    emphasis: "Applied LLM systems, evaluation methodology and operational constraints.",
  },
];

export function rolePreset(id: string): RolePreset | undefined {
  return ROLE_PRESETS.find((r) => r.id === id);
}
