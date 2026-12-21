import { completeStructured } from "./provider";
import { candidateProfileSchema } from "./schemas";
import type { CandidateProfileData } from "../types";

const SYSTEM = `You extract structured candidate information from raw resume text.
Return ONLY valid JSON matching this exact shape:
{
  "name": string,
  "summary": string,
  "education": string[],
  "experience": [{ "company": string, "title": string, "duration": string, "responsibilities": string[], "achievements": string[] }],
  "skills": string[],
  "projects": [{ "name": string, "description": string, "technologies": string[], "impact": string[] }],
  "certifications": string[]
}
If a field is not present in the resume, use an empty string or empty array. Do not invent information.`;

function mockProfile(rawText: string): CandidateProfileData {
  // Deterministic, lightweight mock for local dev without an API key.
  return {
    name: "Candidate",
    summary: rawText.slice(0, 160),
    education: ["B.Tech, Computer Science"],
    experience: [],
    skills: ["JavaScript", "React", "Node.js"],
    projects: [
      {
        name: "Sample Project",
        description: "Built an e-commerce application using React, Node.js, PostgreSQL and Redis.",
        technologies: ["React", "Node.js", "PostgreSQL", "Redis"],
        impact: ["Improved page load time"],
      },
    ],
    certifications: [],
  };
}

export async function parseResume(rawText: string): Promise<CandidateProfileData> {
  return completeStructured<CandidateProfileData>({
    schema: candidateProfileSchema,
    system: SYSTEM,
    user: `RESUME TEXT:\n${rawText.slice(0, 12000)}`,
    // 1200 was far too small: a real resume's structured profile (experience
    // with responsibilities and achievements, projects with technologies and
    // impact, skills, education, certifications) routinely exceeds it, and the
    // response was being truncated mid-object — which surfaced only as
    // "not valid JSON".
    maxTokens: 8000,
    // The heaviest call in the product: ~12k characters in, a full structured
    // profile out. On a free-tier key this regularly exceeds the 45s default,
    // which surfaced to the user as a failed upload.
    timeoutMs: Number(process.env.AI_PARSE_TIMEOUT_MS) || 120_000,
    mockResponse: () => JSON.stringify(mockProfile(rawText)),
  });
}
