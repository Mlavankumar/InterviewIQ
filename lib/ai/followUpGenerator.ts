import { completeStructured } from "./provider";
import { generatedQuestionSchema } from "./schemas";

import type {
  AnswerAnalysis,
  CandidateProfileData,
  GeneratedQuestion,
} from "../types";

// -----------------------------------------------------------------------------
// SYSTEM PROMPT
// -----------------------------------------------------------------------------

const SYSTEM = `You are an expert human interviewer conducting a live technical interview.

Generate ONE natural follow-up question based on the candidate's most recent answer.

The follow-up must feel like something a strong interviewer would naturally ask after listening carefully.

IMPORTANT RULES:

1. FOLLOW THE CONVERSATION
- Start from what the candidate actually said.
- Do not randomly change the topic.
- Identify the most interesting unexplored technical detail in the answer.
- Probe that detail naturally.

2. USE THE RESUME
- The candidate's resume is the source of truth.
- If the candidate mentioned a project, technology, programming language, framework, database, algorithm, internship, research work, or other resume item, use it when relevant.
- Never invent technologies or experience.

3. USE THE SELECTED ROLE
- The question should make sense for the selected target role.
- Connect the candidate's answer to the role when appropriate.
- Do not force the role into every question.

4. USE THE ANSWER ANALYSIS
Look at:
- missing points
- technical issues
- interesting details
- technologies mentioned
- concepts mentioned
- follow-up topics
- depth
- specificity
- technical correctness

Use the strongest follow-up opportunity.

5. BE SPECIFIC

BAD:
"Can you elaborate?"

BAD:
"Can you explain more about your answer?"

BAD:
"Can you go deeper on implementation details?"

GOOD:
"You mentioned using Redis for caching. What data were you caching, and how did you handle cache invalidation?"

GOOD:
"You mentioned using MediaPipe for facial landmarks. How did you convert those landmarks into a signal for detecting distraction?"

GOOD:
"You said you used Logistic Regression with TF-IDF. Why did you choose Logistic Regression, and how did you evaluate whether it was performing well?"

6. CHALLENGE TECHNICAL CLAIMS
If the candidate makes a questionable technical claim, ask a precise question that tests or clarifies that claim.

7. DO NOT REPEAT
Do not ask the same thing in different words.
Do not repeat information that has already been sufficiently discussed.

8. ONE QUESTION ONLY
Return exactly one interview question.
Do not provide an answer.
Do not coach the candidate.
Do not give multiple questions.

The result should sound conversational, intelligent, and specific — like an interviewer who has actually listened to the candidate.`;

// -----------------------------------------------------------------------------
// HELPERS
// -----------------------------------------------------------------------------

function sleep(ms: number) {
  return new Promise((resolve) =>
    setTimeout(resolve, ms)
  );
}

function isRateLimitError(
  error: unknown
): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const err = error as {
    status?: number;
    code?: string;
    message?: string;
  };

  const status = err.status;

  const code =
    err.code?.toLowerCase() || "";

  const message =
    err.message?.toLowerCase() || "";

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

function isTemporaryError(
  error: unknown
): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const err = error as {
    status?: number;
    code?: string;
    message?: string;
  };

  const status = err.status;

  const code =
    err.code?.toLowerCase() || "";

  const message =
    err.message?.toLowerCase() || "";

  return (
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    code === "service_unavailable" ||
    message.includes(
      "temporarily unavailable"
    )
  );
}

// -----------------------------------------------------------------------------
// LOCAL FALLBACK
// -----------------------------------------------------------------------------

function normalizeQuestion(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9+#.\-/ ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function questionSimilarity(a: string, b: string): number {
  const aWords = new Set(
    normalizeQuestion(a)
      .split(" ")
      .filter((word) => word.length > 2)
  );
  const bWords = new Set(
    normalizeQuestion(b)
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

function isDuplicateQuestion(
  candidate: string,
  previousQuestions: string[]
): boolean {
  const normalizedCandidate = normalizeQuestion(candidate);

  return previousQuestions.some((previous) => {
    const normalizedPrevious = normalizeQuestion(previous);

    if (!normalizedCandidate || !normalizedPrevious) {
      return false;
    }

    if (normalizedCandidate === normalizedPrevious) {
      return true;
    }

    return questionSimilarity(candidate, previous) >= 0.78;
  });
}

function mockFollowUp(
  targetRole: string,
  competency: string,
  previousQuestion: string,
  previousAnswer: string,
  analysis: AnswerAnalysis,
  profile: CandidateProfileData,
  previousQuestions: string[] = [],
  followUpNumber = 1
): string {
  const technologies = analysis.technologiesMentioned || [];
  const concepts = analysis.conceptsMentioned || [];
  const interestingDetails = analysis.interestingDetails || [];
  const followUpTopics = analysis.followUpTopics || [];
  const missingPoints = analysis.missingPoints || [];

  const previousQuestionLower = normalizeQuestion(previousQuestion);

  const implementationAlreadyAsked =
    previousQuestionLower.includes("how you actually used") ||
    previousQuestionLower.includes("how did you use") ||
    previousQuestionLower.includes("how the candidate used") ||
    previousQuestionLower.includes("how that concept worked") ||
    previousQuestionLower.includes("how the concept worked") ||
    previousQuestionLower.includes("how you implemented") ||
    previousQuestionLower.includes("how it worked");

  const challengeAlreadyAsked =
    previousQuestionLower.includes("challenge") ||
    previousQuestionLower.includes("difficult") ||
    previousQuestionLower.includes("problem") ||
    previousQuestionLower.includes("issue") ||
    previousQuestionLower.includes("bug");

  const reasonAlreadyAsked =
    previousQuestionLower.includes("why") ||
    previousQuestionLower.includes("reason") ||
    previousQuestionLower.includes("chose") ||
    previousQuestionLower.includes("decision") ||
    previousQuestionLower.includes("trade-off") ||
    previousQuestionLower.includes("tradeoff");

  const candidates: string[] = [];

  if (technologies.length > 0) {
    const technology = technologies[0];

    if (implementationAlreadyAsked || followUpNumber >= 2) {
      candidates.push(
        `Now that you have explained how you used ${technology}, what was the hardest part of making that approach work reliably, and how did you validate it?`,
        `What limitation did you encounter with ${technology}, and what would you change if you built the project again?`,
        `How did you test the ${technology} part of the project, and what did you do when something did not behave as expected?`
      );
    } else if (challengeAlreadyAsked) {
      candidates.push(
        `You described a challenge with ${technology}. What would you change about your approach if you built it again?`,
        `How did you determine that your solution to the ${technology} problem was actually effective?`
      );
    } else if (reasonAlreadyAsked) {
      candidates.push(
        `You have explained why you chose ${technology}. How did you verify that choice was effective in your project?`,
        `What trade-off did you accept by choosing ${technology}?`
      );
    } else {
      candidates.push(
        `You mentioned using ${technology}. Can you explain how you actually used ${technology} in the project and what technical challenge you faced with it?`
      );
    }
  }

  if (concepts.length > 0) {
    const concept = concepts[0];

    if (implementationAlreadyAsked || followUpNumber >= 2) {
      candidates.push(
        `You have already explained how ${concept} worked in your implementation. What limitation or trade-off did you encounter with that approach?`,
        `How did you verify that your use of ${concept} was working correctly?`,
        `If you redesigned that part today, what would you change about your approach to ${concept}?`
      );
    } else if (reasonAlreadyAsked) {
      candidates.push(
        `You have explained why you chose that approach for ${concept}. How did you test whether it worked as expected?`
      );
    } else {
      candidates.push(
        `You mentioned ${concept}. Can you explain how that concept worked in your implementation and why you chose that approach?`
      );
    }
  }

  if (interestingDetails.length > 0) {
    candidates.push(
      `You mentioned a specific implementation detail there. What was the main trade-off you had to consider when building it?`,
      `What did you learn from implementing that part, and what would you improve now?`
    );
  }

  if (followUpTopics.length > 0) {
    candidates.push(
      `What was your specific approach to handling that part, and how did you verify that it worked?`
    );
  }

  if (missingPoints.length > 0) {
    candidates.push(
      `Can you give me a concrete example of ${missingPoints[0].toLowerCase()} from your implementation?`
    );
  }

  candidates.push(
    `What was the most difficult technical decision you made in this part of the project, and what led you to it?`,
    `If you had another week to improve this implementation, what would you change first and why?`,
    `What evidence or testing gave you confidence that your implementation was working correctly?`,
    `For the ${targetRole} role, what technical lesson from this project would you carry into your next implementation?`
  );

  const selected =
    candidates.find(
      (candidate) => !isDuplicateQuestion(candidate, previousQuestions)
    ) || candidates[0];

  return JSON.stringify({
    question: selected,
    competency,
    type: "FOLLOW_UP",
    reason:
      followUpNumber >= 2
        ? "The previous answer was worth probing further, so the interviewer is testing a different dimension rather than repeating the earlier question."
        : "The candidate introduced a concrete detail that provides a natural technical follow-up.",
  });
}

// -----------------------------------------------------------------------------
// PUBLIC FUNCTION
// -----------------------------------------------------------------------------

export async function generateFollowUp(
  params: {
    targetRole: string;
    competency: string;
    previousQuestion: string;
    previousAnswer: string;
    analysis: AnswerAnalysis;
    profile: CandidateProfileData;
    previousQuestions?: string[];
    followUpNumber?: number;
  }
): Promise<GeneratedQuestion> {
  const {
    targetRole,
    competency,
    previousQuestion,
    previousAnswer,
    analysis,
    profile,
    previousQuestions = [],
    followUpNumber = 1,
  } = params;

  // ---------------------------------------------------------------------------
  // Mock mode
  // ---------------------------------------------------------------------------

  if (
    process.env.AI_PROVIDER ===
    "mock"
  ) {
    return JSON.parse(
      mockFollowUp(
        targetRole,
        competency,
        previousQuestion,
        previousAnswer,
        analysis,
        profile,
        previousQuestions,
        followUpNumber
      )
    ) as GeneratedQuestion;
  }

  // ---------------------------------------------------------------------------
  // Try Gemini
  // ---------------------------------------------------------------------------

  try {
    return await completeStructured<GeneratedQuestion>({
    schema: generatedQuestionSchema,
      system: SYSTEM,

      user: `SELECTED TARGET ROLE:
${targetRole}

CURRENT COMPETENCY:
${competency}

PREVIOUS QUESTION:
${previousQuestion}

CANDIDATE'S ANSWER:
${previousAnswer}

ANSWER ANALYSIS:
${JSON.stringify(
  analysis,
  null,
  2
)}

CANDIDATE RESUME:
${JSON.stringify(
  profile,
  null,
  2
)}

IMPORTANT:

Listen to the candidate's answer first.

Then identify the single most valuable thing to probe next.

Prefer:
1. A specific technology mentioned.
2. A technical concept mentioned.
3. A project implementation detail.
4. A technical decision.
5. A challenge or trade-off.
6. A questionable technical claim.
7. A missing but important implementation detail.

The follow-up should feel like a natural continuation of the conversation.

FOLLOW-UP DEPTH: ${followUpNumber}

PREVIOUS QUESTIONS IN THIS INTERVIEW:
${JSON.stringify(previousQuestions, null, 2)}

ANTI-REPETITION RULES:
- Never repeat or closely paraphrase any previous question.
- If the previous question already asked how a technology/concept was implemented, do NOT ask implementation again.
- Instead probe validation, reliability, limitations, trade-offs, debugging, performance, or what the candidate would change.
- If the current topic has already been explored deeply, choose a different aspect or let the orchestrator move to a new topic.
- Do not claim the candidate mentioned something unless it appears in the candidate's answer.

Do not simply ask the candidate to "elaborate".

Generate exactly ONE follow-up question.

Return ONLY:
{
  "question": string,
  "competency": string,
  "type": "FOLLOW_UP",
  "reason": string
}`,

      maxTokens: 400,

      mockResponse: () =>
        mockFollowUp(
          targetRole,
          competency,
          previousQuestion,
          previousAnswer,
          analysis,
          profile,
          previousQuestions,
          followUpNumber
        ),
    });
  } catch (error) {
    console.error(
      "Follow-up generation failed:",
      error
    );

    // -------------------------------------------------------------------------
    // 429
    //
    // DO NOT retry rate limits.
    // Immediately use local resume-aware fallback.
    // -------------------------------------------------------------------------

    if (
      isRateLimitError(error)
    ) {
      console.warn(
        "Gemini rate limit reached during follow-up generation. Using local resume-aware fallback."
      );

      return JSON.parse(
        mockFollowUp(
          targetRole,
          competency,
          previousQuestion,
          previousAnswer,
          analysis,
          profile,
          previousQuestions,
          followUpNumber
        )
      ) as GeneratedQuestion;
    }

    // -------------------------------------------------------------------------
    // Temporary Gemini problem
    // -------------------------------------------------------------------------

    if (
      isTemporaryError(error)
    ) {
      for (
        let attempt = 1;
        attempt <= 2;
        attempt++
      ) {
        const delay =
          attempt * 1500;

        console.log(
          `Gemini temporarily unavailable. Retrying follow-up generation in ${delay}ms...`
        );

        await sleep(delay);

        try {
          return await completeStructured<GeneratedQuestion>({
    schema: generatedQuestionSchema,
            system: SYSTEM,

            user: `SELECTED TARGET ROLE:
${targetRole}

CURRENT COMPETENCY:
${competency}

PREVIOUS QUESTION:
${previousQuestion}

CANDIDATE'S ANSWER:
${previousAnswer}

ANSWER ANALYSIS:
${JSON.stringify(
  analysis,
  null,
  2
)}

CANDIDATE RESUME:
${JSON.stringify(
  profile,
  null,
  2
)}

Generate exactly ONE natural follow-up question based on the candidate's answer.

FOLLOW-UP DEPTH: ${followUpNumber}

PREVIOUS QUESTIONS IN THIS INTERVIEW:
${JSON.stringify(previousQuestions, null, 2)}

Never repeat or closely paraphrase a previous question. If the previous question already covered implementation, switch to validation, challenge, limitation, trade-off, debugging, performance, or improvement.

Focus on:
- technologies mentioned
- concepts mentioned
- projects
- implementation details
- technical decisions
- challenges
- trade-offs
- missing details

Do not repeat the previous question.

Return ONLY:
{
  "question": string,
  "competency": string,
  "type": "FOLLOW_UP",
  "reason": string
}`,

            maxTokens: 400,

            mockResponse: () =>
              mockFollowUp(
                targetRole,
                competency,
                previousQuestion,
                previousAnswer,
                analysis,
                profile,
                previousQuestions,
                followUpNumber
              ),
          });
        } catch (
          retryError
        ) {
          console.error(
            `Follow-up generation retry ${attempt} failed:`,
            retryError
          );

          // If retry turns into 429, stop retrying.
          if (
            isRateLimitError(
              retryError
            )
          ) {
            console.warn(
              "Gemini rate limit reached during follow-up retry. Using local fallback."
            );

            return JSON.parse(
              mockFollowUp(
                targetRole,
                competency,
                previousQuestion,
                previousAnswer,
                analysis,
                profile,
          previousQuestions,
        followUpNumber
              )
            ) as GeneratedQuestion;
          }
        }
      }

      console.warn(
        "Gemini remained unavailable. Using local follow-up fallback."
      );

      return JSON.parse(
        mockFollowUp(
          targetRole,
          competency,
          previousQuestion,
          previousAnswer,
          analysis,
          profile,
          previousQuestions,
          followUpNumber
        )
      ) as GeneratedQuestion;
    }

    // -------------------------------------------------------------------------
    // Any other error
    //
    // Do not let an AI provider failure kill the interview.
    // -------------------------------------------------------------------------

    console.warn(
      "Unexpected AI error during follow-up generation. Using local fallback."
    );

    return JSON.parse(
      mockFollowUp(
        targetRole,
        competency,
        previousQuestion,
        previousAnswer,
        analysis,
        profile,
        previousQuestions,
        followUpNumber
      )
    ) as GeneratedQuestion;
  }
}