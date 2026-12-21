/**
 * Unit tests for the AI layer primitives.
 *
 * These deliberately avoid Prisma so they can run while `prisma generate` is
 * blocked by the network allowlist. The database-backed interview engine tests
 * live in tests/interviewEngine.test.ts and cannot run until that is resolved.
 */
import { describe, it, expect, afterEach } from "vitest";
import {
  answerAnalysisSchema,
  candidateProfileSchema,
  interviewFeedbackSchema,
  interviewPlanSchema,
} from "../lib/ai/schemas";
import {
  coerceInterviewMode,
  weightedScore,
  MODE_DEFINITIONS,
  INTERVIEW_MODES,
  ROLE_PRESETS,
} from "../lib/interviewModes";
import { parseJson, AIError, isProviderConfigured } from "../lib/ai/provider";

describe("AI response schemas", () => {
  it("clamps out-of-range scores instead of rejecting the whole analysis", () => {
    const parsed = answerAnalysisSchema.parse({
      overallScore: 150,
      technicalCorrectness: -20,
      relevance: 70.4,
      depth: 65,
      clarity: 80,
      specificity: 55,
      strengths: ["explained bootstrap sampling"],
      missingPoints: [],
      technicalIssues: [],
      needsFollowUp: true,
      followUpReason: "mentioned Redis without explaining eviction",
      recommendedAction: "FOLLOW_UP",
    });
    expect(parsed.overallScore).toBe(100);
    expect(parsed.technicalCorrectness).toBe(0);
    expect(parsed.relevance).toBe(70);
  });

  it("collapses an unknown recommendedAction to a safe default", () => {
    const parsed = answerAnalysisSchema.parse({
      overallScore: 50, technicalCorrectness: 50, relevance: 50,
      depth: 50, clarity: 50, specificity: 50,
      strengths: [], missingPoints: [], technicalIssues: [],
      needsFollowUp: false, followUpReason: "",
      recommendedAction: "INTERROGATE_HARDER",
    });
    // An unrecognised action must not reach the state machine.
    expect(parsed.recommendedAction).toBe("NEXT_COMPETENCY");
  });

  it("normalizes nulls and bare strings into arrays", () => {
    const parsed = candidateProfileSchema.parse({
      name: "Anvitha",
      summary: null,
      education: "B.Tech Computer Science",
      experience: [],
      skills: ["Python", 42, null, "  SQL  "],
      projects: [],
      certifications: null,
    });
    expect(parsed.summary).toBe("");
    expect(parsed.education).toEqual(["B.Tech Computer Science"]);
    expect(parsed.skills).toEqual(["Python", "SQL"]);
    expect(parsed.certifications).toEqual([]);
  });

  it("rejects a plan with no competencies", () => {
    expect(interviewPlanSchema.safeParse({ competencies: [] }).success).toBe(false);
  });

  it("accepts a well-formed report", () => {
    const res = interviewFeedbackSchema.safeParse({
      overallScore: 72,
      categories: {
        technicalKnowledge: 70, communication: 80, problemSolving: 65,
        answerDepth: 68, relevance: 75, clarity: 82,
      },
      strengths: ["clear structure"],
      weaknesses: ["shallow on indexing"],
      questionFeedback: [],
      learningRecommendations: [],
    });
    expect(res.success).toBe(true);
  });
});

describe("Interview modes and rubrics", () => {
  it("defines every declared mode", () => {
    for (const m of INTERVIEW_MODES) expect(MODE_DEFINITIONS[m]).toBeDefined();
  });

  it("gives each mode weights summing to 1", () => {
    for (const m of INTERVIEW_MODES) {
      const w = MODE_DEFINITIONS[m].weights;
      const sum = Object.values(w).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1, 5);
    }
  });

  it("maps legacy interviewType strings onto real modes", () => {
    // The shipped UI hardcoded this value; existing rows must still resolve.
    expect(coerceInterviewMode("AI Mock Interview")).toBe("TECHNICAL");
    expect(coerceInterviewMode("HR Round")).toBe("HR");
    expect(coerceInterviewMode("project deep dive")).toBe("PROJECT_DEEP_DIVE");
    expect(coerceInterviewMode("Resume based")).toBe("RESUME_BASED");
    expect(coerceInterviewMode(undefined)).toBe("TECHNICAL");
  });

  it("weights technical accuracy heavily in TECHNICAL and barely in HR", () => {
    const scores = {
      technicalAccuracy: 100, conceptualUnderstanding: 0,
      depthOfExplanation: 0, relevance: 0, communicationClarity: 0,
    };
    const tech = weightedScore("TECHNICAL", scores);
    const hr = weightedScore("HR", scores);
    expect(tech).toBeGreaterThan(hr);
    expect(tech).toBe(35);
    expect(hr).toBe(5);
  });

  it("does not penalise an HR answer for lacking technical accuracy", () => {
    const strongBehavioural = {
      technicalAccuracy: 0, conceptualUnderstanding: 70,
      depthOfExplanation: 80, relevance: 90, communicationClarity: 90,
    };
    expect(weightedScore("HR", strongBehavioural)).toBeGreaterThanOrEqual(80);
  });

  it("keeps aggregate scores inside 0-100", () => {
    const maxed = {
      technicalAccuracy: 100, conceptualUnderstanding: 100,
      depthOfExplanation: 100, relevance: 100, communicationClarity: 100,
    };
    for (const m of INTERVIEW_MODES) {
      expect(weightedScore(m, maxed)).toBe(100);
      expect(weightedScore(m, { technicalAccuracy: 0, conceptualUnderstanding: 0, depthOfExplanation: 0, relevance: 0, communicationClarity: 0 })).toBe(0);
    }
  });

  it("gives every role preset real competencies, not just a label", () => {
    expect(ROLE_PRESETS.length).toBeGreaterThanOrEqual(8);
    for (const p of ROLE_PRESETS) {
      expect(p.competencies.length).toBeGreaterThanOrEqual(4);
      expect(p.emphasis.length).toBeGreaterThan(20);
    }
  });
});

describe("provider: JSON extraction", () => {
  it("reads JSON out of a markdown fence", () => {
    expect(parseJson<{ a: number }>('```json\n{"a":1}\n```').a).toBe(1);
  });

  it("ignores prose before and after the JSON value", () => {
    const raw = 'Sure! Here is the analysis:\n{"a": 1, "b": "}"}\nHope that helps.';
    expect(parseJson<{ a: number; b: string }>(raw)).toEqual({ a: 1, b: "}" });
  });

  it("throws a typed AIError on unparseable output", () => {
    try {
      parseJson("I cannot answer that.");
      throw new Error("should have thrown");
    } catch (e) {
      expect(e).toBeInstanceOf(AIError);
      expect((e as AIError).kind).toBe("INVALID_RESPONSE");
    }
  });
});

describe("provider: configuration detection", () => {
  const original = { ...process.env };
  afterEach(() => { process.env = { ...original }; });

  it("treats the shipped placeholder key as not configured", () => {
    process.env.AI_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "paste-your-gemini-api-key";
    expect(isProviderConfigured()).toBe(false);
  });

  it("treats an empty key as not configured", () => {
    process.env.AI_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "";
    expect(isProviderConfigured()).toBe(false);
  });

  it("accepts a realistic key", () => {
    process.env.AI_PROVIDER = "gemini";
    process.env.GEMINI_API_KEY = "AIzaSyD-not-a-real-key-000000000000000";
    expect(isProviderConfigured()).toBe(true);
  });

  it("reports mock mode as configured", () => {
    process.env.AI_PROVIDER = "mock";
    expect(isProviderConfigured()).toBe(true);
  });
});

describe("AIError classification", () => {
  it("marks only transient kinds as retryable", () => {
    expect(new AIError("RATE_LIMIT", "x").transient).toBe(true);
    expect(new AIError("TIMEOUT", "x").transient).toBe(true);
    expect(new AIError("UNAVAILABLE", "x").transient).toBe(true);
    expect(new AIError("AUTH", "x").transient).toBe(false);
    expect(new AIError("NOT_CONFIGURED", "x").transient).toBe(false);
  });

  it("never leaks provider internals in the user-facing message", () => {
    const e = new AIError("AUTH", "OpenAI 401: sk-proj-abc123 invalid");
    expect(e.userMessage).not.toContain("sk-proj");
    expect(e.userMessage).not.toContain("401");
  });
});
