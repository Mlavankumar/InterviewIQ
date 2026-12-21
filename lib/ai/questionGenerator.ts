import { completeStructured } from "./provider";
import { generatedQuestionSchema } from "./schemas";

import type {
  CandidateProfileData,
  Competency,
  GeneratedQuestion,
} from "../types";

/**
 * Resume-first main-question generator.
 *
 * The competency is used as an evaluation lens, not as a script.
 * The conversation should start from something concrete in the candidate's
 * resume and then become deeper as answers arrive.
 */

const SYSTEM = `You are a highly experienced human technical interviewer conducting a real, conversational interview.

You are NOT a questionnaire generator.
You are an interviewer who has actually read the candidate's resume.

CORE BEHAVIOUR
1. Start from something concrete in the candidate's resume whenever possible.
2. Ask naturally, as a human interviewer would speak.
3. Do not use the same opening pattern in every interview.
4. Do not begin every interview with "Looking across the projects and technologies on your resume...".
5. Do not sound formal, robotic, or like an exam.
6. Ask exactly ONE question.
7. Never invent experience, projects, technologies, employers, or achievements.
8. The selected competency is an evaluation lens. It must NOT force a generic competency question.
9. If previous questions exist, continue the conversation rather than restarting it.
10. If a project has already been discussed deeply, use another relevant resume item.

NATURAL OPENING EXAMPLES
- "I noticed you worked on X. What made you build it in the first place?"
- "X caught my attention on your resume. What was the hardest part of getting it to work?"
- "Let's start with X. What did you personally own in that project?"
- "You have X on your resume. How did that actually come together?"
- "I saw X in your projects. What was the most interesting technical decision you made there?"
- "Tell me about X — especially the part where you had to make a technical decision rather than just follow a tutorial."

FOLLOW-UP/PROGRESSION
- If a previous answer mentions a technology, project detail, decision, bug, metric, architecture choice, or trade-off, prefer that concrete detail.
- Do not repeatedly ask the candidate to introduce the same project.
- If the candidate has already explained implementation, move to validation, reliability, debugging, performance, security, limitations, trade-offs, or improvement.
- If the previous answer was vague, ask for one concrete detail.
- If a topic is exhausted, naturally move to another resume item.

ANTI-REPETITION
- Never repeat or closely paraphrase a previous question.
- Avoid generic prompts such as "Tell me about your skills" or "What is your approach to problem solving?" when resume evidence exists.
- Avoid "Can you elaborate?" without a concrete topic.
- Do not ask about technologies that are not present in the candidate profile unless required by the role.

The result should sound like a real interviewer speaking to one candidate, not a template.`;

function normalize(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+#.\-/ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRateLimitError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const err = error as {
    status?: number;
    code?: string;
    message?: string;
  };

  const status = err.status;
  const code = err.code?.toLowerCase() || "";
  const message = err.message?.toLowerCase() || "";

  return (
    status === 429 ||
    code === "rate_limit_exceeded" ||
    code === "resource_exhausted" ||
    message.includes("429") ||
    message.includes("rate limit") ||
    message.includes("quota") ||
    message.includes("resource exhausted")
  );
}

function isTemporaryError(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;

  const err = error as {
    status?: number;
    code?: string;
    message?: string;
  };

  const status = err.status;
  const code = err.code?.toLowerCase() || "";
  const message = err.message?.toLowerCase() || "";

  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    code === "service_unavailable" ||
    message.includes("temporarily unavailable")
  );
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim()
    ? value.trim()
    : null;
}

function extractNames(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  const result: string[] = [];

  for (const item of value) {
    if (typeof item === "string" && item.trim()) {
      result.push(item.trim());
      continue;
    }

    if (item && typeof item === "object") {
      const obj = asRecord(item);
      const name =
        stringValue(obj.name) ||
        stringValue(obj.title) ||
        stringValue(obj.projectName) ||
        stringValue(obj.role) ||
        stringValue(obj.company);

      if (name) result.push(name);
    }
  }

  return [...new Set(result)];
}

function extractSkills(profile: CandidateProfileData): string[] {
  const raw = (profile as unknown as Record<string, unknown>).skills;

  if (Array.isArray(raw)) {
    return extractNames(raw);
  }

  if (raw && typeof raw === "object") {
    const result: string[] = [];
    for (const value of Object.values(raw)) {
      result.push(...extractNames(value));
    }
    return [...new Set(result)];
  }

  return [];
}

function extractProjects(profile: CandidateProfileData): string[] {
  return extractNames(
    (profile as unknown as Record<string, unknown>).projects
  );
}

function extractExperience(profile: CandidateProfileData): string[] {
  return extractNames(
    (profile as unknown as Record<string, unknown>).experience
  );
}

function extractCertifications(profile: CandidateProfileData): string[] {
  return extractNames(
    (profile as unknown as Record<string, unknown>).certifications
  );
}

function wasMentioned(topic: string, previousQuestions: string[], previousAnswers: string[]): boolean {
  const needle = normalize(topic);
  if (!needle) return false;

  return [...previousQuestions, ...previousAnswers].some((text) =>
    normalize(text).includes(needle)
  );
}

function isDuplicateQuestion(candidate: string, previousQuestions: string[]): boolean {
  const a = normalize(candidate);
  if (!a) return true;

  const aWords = new Set(a.split(" ").filter((w) => w.length > 2));

  return previousQuestions.some((previous) => {
    const b = normalize(previous);
    if (!b) return false;
    if (a === b) return true;

    const bWords = new Set(b.split(" ").filter((w) => w.length > 2));
    if (!aWords.size || !bWords.size) return false;

    let intersection = 0;
    for (const word of aWords) {
      if (bWords.has(word)) intersection += 1;
    }

    const union = new Set([...aWords, ...bWords]).size;
    return union > 0 && intersection / union >= 0.78;
  });
}

function pickVariant<T>(items: T[], salt: string): T {
  if (items.length === 1) return items[0];

  // Time adds natural variation between separate interview sessions.
  // The salt makes the choice depend on the candidate/topic too.
  let hash = Math.floor(Date.now() / 1000);
  for (let i = 0; i < salt.length; i += 1) {
    hash = (hash * 31 + salt.charCodeAt(i)) | 0;
  }

  const index = Math.abs(hash) % items.length;
  return items[index];
}

function roleLabel(targetRole: string): string {
  const map: Record<string, string> = {
    se: "Software Engineer",
    fe: "Frontend Developer",
    be: "Backend Developer",
    fs: "Full Stack Developer",
    da: "Data Analyst",
    ds: "Data Scientist",
    ml: "AI/ML Engineer",
    aiml: "AI/ML Engineer",
    bi: "BI Analyst",
    ba: "Business Analyst",
    pm: "Product Manager",
    uiux: "UI/UX Designer",
  };

  return map[targetRole.trim().toLowerCase()] || targetRole;
}

function chooseFreshTopic(
  projects: string[],
  skills: string[],
  experience: string[],
  certifications: string[],
  previousQuestions: string[],
  previousAnswers: string[]
): { kind: string; value: string } | null {
  const pools: Array<{ kind: string; values: string[] }> = [
    { kind: "project", values: projects },
    { kind: "experience", values: experience },
    { kind: "skill", values: skills },
    { kind: "certification", values: certifications },
  ];

  const fresh: Array<{ kind: string; value: string }> = [];

  for (const pool of pools) {
    for (const value of pool.values) {
      if (!wasMentioned(value, previousQuestions, previousAnswers)) {
        fresh.push({ kind: pool.kind, value });
      }
    }
  }

  if (!fresh.length) return null;

  return pickVariant(fresh, `${projects.join("|")}|${skills.join("|")}`);
}

function buildOpeningQuestion(
  targetRole: string,
  competency: Competency,
  profile: CandidateProfileData,
  previousQuestions: string[],
  previousAnswers: string[]
): GeneratedQuestion {
  const projects = extractProjects(profile);
  const skills = extractSkills(profile);
  const experience = extractExperience(profile);
  const certifications = extractCertifications(profile);
  const role = roleLabel(targetRole);

  const fresh = chooseFreshTopic(
    projects,
    skills,
    experience,
    certifications,
    previousQuestions,
    previousAnswers
  );

  if (fresh) {
    const topic = fresh.value;
    let candidates: string[];

    if (fresh.kind === "project") {
      candidates = [
        `I noticed ${topic} on your resume. What made you build it in the first place?`,
        `${topic} caught my attention on your resume. What problem were you trying to solve with it?`,
        `Let's start with ${topic}. What did you personally own in that project?`,
        `You worked on ${topic}. What was the hardest technical part for you?`,
        `I saw ${topic} in your projects. What was one technical decision you had to make yourself?`,
        `Tell me about ${topic}. I'm especially interested in the part where you had to figure something out rather than just follow an existing approach.`,
      ];
    } else if (fresh.kind === "skill") {
      candidates = [
        `I saw ${topic} in your skills. Where have you actually used it?`,
        `You list ${topic} on your resume. What have you built with it that you're most comfortable discussing?`,
        `You've worked with ${topic}. What was the first real problem you solved using it?`,
        `I noticed ${topic} on your resume. What part of using it required the most thought?`,
      ];
    } else if (fresh.kind === "experience") {
      candidates = [
        `I noticed ${topic} in your experience. What was the most technically interesting thing you worked on there?`,
        `Tell me a little about your work with ${topic}. What did you personally contribute?`,
        `When you were working with ${topic}, what was a problem you had to solve yourself?`,
      ];
    } else {
      candidates = [
        `I noticed ${topic} on your resume. What did you actually work on while earning that certification?`,
        `You have ${topic} listed. What practical knowledge from it have you actually used?`,
      ];
    }

    const question =
      candidates.find(
        (candidate) => !isDuplicateQuestion(candidate, previousQuestions)
      ) || candidates[0];

    return {
      question,
      competency: competency.name,
      type: "MAIN",
      reason: `Resume-first opening focused on the candidate's ${fresh.kind} "${topic}" rather than a generic interview prompt.`,
    };
  }

  // Only use a generic role question when the profile genuinely has no usable
  // resume topic. Even here, rotate the opening style so interviews do not
  // always start with the same sentence.
  const genericOpenings = [
    `Before we get into the technical details, what kind of work have you enjoyed building most so far, and what made it interesting to you?`,
    `Let's start broadly for a moment: what technical problem have you found most interesting to solve recently?`,
    `To get a feel for how you work, tell me about something technical you built or worked on recently that you're happy to discuss.`,
    `What piece of technical work from your recent experience would you like me to dig into with you?`,
  ];

  const question =
    genericOpenings.find(
      (candidate) => !isDuplicateQuestion(candidate, previousQuestions)
    ) || genericOpenings[0];

  return {
    question,
    competency: competency.name,
    type: "MAIN",
    reason: `Resume evidence was unavailable, so a conversational ${role} opening was used instead of the old fixed question.`,
  };
}

function buildAdaptiveFallback(
  targetRole: string,
  competency: Competency,
  profile: CandidateProfileData,
  previousQuestions: string[],
  previousAnswers: string[]
): GeneratedQuestion {
  const answer = previousAnswers[previousAnswers.length - 1] || "";
  const normalizedAnswer = normalize(answer);
  const projects = extractProjects(profile);
  const skills = extractSkills(profile);
  const role = roleLabel(targetRole);

  const mentionedSkills = skills.filter((skill) =>
    normalizedAnswer.includes(normalize(skill))
  );

  const concepts = [
    "api",
    "rest",
    "database",
    "sql",
    "python",
    "java",
    "javascript",
    "typescript",
    "react",
    "next.js",
    "node.js",
    "machine learning",
    "deep learning",
    "nlp",
    "computer vision",
    "opencv",
    "mediapipe",
    "firebase",
    "regression",
    "classification",
    "authentication",
    "jwt",
    "testing",
    "deployment",
    "algorithm",
    "data structure",
    "pandas",
    "numpy",
    "scikit-learn",
    "xgboost",
    "transformers",
  ];

  const mentionedConcepts = concepts.filter((concept) =>
    normalizedAnswer.includes(normalize(concept))
  );

  if (mentionedSkills.length) {
    const skill = mentionedSkills[0];
    const candidates = [
      `You mentioned ${skill}. What made that the right choice for this part of the project?`,
      `You used ${skill} there. What was the trickiest part of making it work reliably?`,
      `You brought up ${skill}. How did you validate that your implementation was actually working?`,
      `You used ${skill} in that project. What limitation did you run into?`,
    ];

    const question = candidates.find(
      (candidate) => !isDuplicateQuestion(candidate, previousQuestions)
    ) || candidates[0];

    return {
      question,
      competency: competency.name,
      type: "MAIN",
      reason: `Adaptive fallback followed the candidate's mention of ${skill}.`,
    };
  }

  if (mentionedConcepts.length) {
    const concept = mentionedConcepts[0];
    const candidates = [
      `You mentioned ${concept}. How did that actually fit into your implementation?`,
      `You brought up ${concept}. What was the main challenge around that part?`,
      `You mentioned ${concept}. How did you test or validate that piece?`,
    ];

    const question = candidates.find(
      (candidate) => !isDuplicateQuestion(candidate, previousQuestions)
    ) || candidates[0];

    return {
      question,
      competency: competency.name,
      type: "MAIN",
      reason: `Adaptive fallback followed a concrete technical concept from the candidate's answer.`,
    };
  }

  if (answer.trim()) {
    const wordCount = answer.trim().split(/\s+/).length;
    const candidates =
      wordCount < 25
        ? [
            `What was your specific contribution to that work?`,
            `Can you give me one concrete example from that experience?`,
            `What was the main technical decision you made there?`,
          ]
        : [
            `You mentioned a few things there. Which part caused the most technical difficulty for you?`,
            `What trade-off did you have to make in that approach?`,
            `How did you know that your solution was working well?`,
          ];

    const question = candidates.find(
      (candidate) => !isDuplicateQuestion(candidate, previousQuestions)
    ) || candidates[0];

    return {
      question,
      competency: competency.name,
      type: "MAIN",
      reason: "Adaptive fallback continued from the candidate's previous answer instead of restarting the interview.",
    };
  }

  const freshProject = projects.find(
    (project) => !wasMentioned(project, previousQuestions, previousAnswers)
  );

  if (freshProject) {
    return {
      question: `I noticed ${freshProject} on your resume. What part of that project did you find most challenging?`,
      competency: competency.name,
      type: "MAIN",
      reason: `The interviewer moved to a fresh resume project for the ${role} role.`,
    };
  }

  return buildOpeningQuestion(
    targetRole,
    competency,
    profile,
    previousQuestions,
    previousAnswers
  );
}

function buildUserPrompt(params: {
  targetRole: string;
  experienceLevel: string;
  profile: CandidateProfileData;
  competency: Competency;
  previousQuestions: string[];
  previousAnswers: string[];
}): string {
  return `TARGET ROLE:
${roleLabel(params.targetRole)}

EXPERIENCE LEVEL:
${params.experienceLevel}

CURRENT EVALUATION AREA:
${params.competency.name}

EVALUATION CRITERIA:
${params.competency.evaluationCriteria.join(", ")}

CANDIDATE PROFILE:
${JSON.stringify(params.profile, null, 2)}

PREVIOUS QUESTIONS:
${params.previousQuestions.length ? params.previousQuestions.map((q) => `- ${q}`).join("\n") : "(none — this is the opening question)"}

PREVIOUS ANSWERS:
${params.previousAnswers.length ? params.previousAnswers.map((a) => `- ${a}`).join("\n") : "(none — this is the opening question)"}

DECISION RULES:
- If this is the opening question, choose one concrete resume item and ask about it naturally.
- Vary the opening phrasing. Do not use a fixed first-question template.
- If previous answers exist, continue from the most interesting concrete detail in the latest answer.
- Do not restart a project introduction that was already discussed.
- Do not repeat or closely paraphrase any previous question.
- If implementation has already been discussed, move to validation, debugging, reliability, performance, security, limitations, trade-offs, or improvement.
- Keep competency as an evaluation lens, not a conversation script.
- Sound warm, concise, curious, and conversational.
- Return exactly ONE question.

Return ONLY:
{
  "question": string,
  "competency": string,
  "type": "MAIN",
  "reason": string
}`;
}

async function generateWithAI(params: {
  targetRole: string;
  experienceLevel: string;
  profile: CandidateProfileData;
  competency: Competency;
  previousQuestions: string[];
  previousAnswers: string[];
}): Promise<GeneratedQuestion> {
  return completeStructured<GeneratedQuestion>({
    schema: generatedQuestionSchema,
    system: SYSTEM,
    user: buildUserPrompt(params),
    maxTokens: 450,
    mockResponse: () =>
      JSON.stringify(
        buildAdaptiveFallback(
          params.targetRole,
          params.competency,
          params.profile,
          params.previousQuestions,
          params.previousAnswers
        )
      ),
  });
}

export async function generateMainQuestion(params: {
  targetRole: string;
  experienceLevel: string;
  profile: CandidateProfileData;
  competency: Competency;
  previousQuestions: string[];
  previousAnswers: string[];
}): Promise<GeneratedQuestion> {
  const localFallback = () =>
    buildAdaptiveFallback(
      params.targetRole,
      params.competency,
      params.profile,
      params.previousQuestions,
      params.previousAnswers
    );

  // Explicit mock mode still gets a conversational, resume-aware interviewer.
  // It no longer uses the old fixed fallback sentence.
  if (process.env.AI_PROVIDER === "mock") {
    return localFallback();
  }

  try {
    const generated = await generateWithAI(params);

    if (isDuplicateQuestion(generated.question, params.previousQuestions)) {
      console.warn("Generated main question was a duplicate. Using adaptive fallback.");
      return localFallback();
    }

    return generated;
  } catch (error) {
    console.error("Main question generation failed:", error);

    // Do not hammer Gemini when quota/rate-limits are reached.
    if (isRateLimitError(error)) {
      console.warn("Gemini rate limit reached. Using adaptive local question.");
      return localFallback();
    }

    if (isTemporaryError(error)) {
      for (let attempt = 1; attempt <= 2; attempt += 1) {
        const delay = attempt * 1200;
        console.warn(`Temporary Gemini error. Retrying in ${delay}ms.`);
        await sleep(delay);

        try {
          const generated = await generateWithAI(params);

          if (!isDuplicateQuestion(generated.question, params.previousQuestions)) {
            return generated;
          }
        } catch (retryError) {
          console.error(`Main question retry ${attempt} failed:`, retryError);

          if (isRateLimitError(retryError)) {
            return localFallback();
          }
        }
      }
    }

    return localFallback();
  }
}
