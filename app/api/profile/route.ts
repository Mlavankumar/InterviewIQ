import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import type { CandidateProfileData } from "@/lib/types";

export const dynamic = "force-dynamic";

/**
 * The candidate's extracted profile.
 *
 * The product requires that extraction is *reviewable*: "Allow users to review
 * and correct extracted information before it becomes their interview
 * context." Parsing previously wrote the profile and there was no way to touch
 * it again, so a mis-parsed skill silently shaped every future interview.
 */

const experience = z.object({
  company: z.string().max(200).default(""),
  title: z.string().max(200).default(""),
  duration: z.string().max(100).default(""),
  responsibilities: z.array(z.string().max(500)).max(20).default([]),
  achievements: z.array(z.string().max(500)).max(20).default([]),
});

const project = z.object({
  name: z.string().max(200).default(""),
  description: z.string().max(2000).default(""),
  technologies: z.array(z.string().max(80)).max(40).default([]),
  impact: z.array(z.string().max(500)).max(20).default([]),
});

const profileSchema = z.object({
  name: z.string().max(200).default(""),
  summary: z.string().max(4000).default(""),
  education: z.array(z.string().max(300)).max(20).default([]),
  experience: z.array(experience).max(25).default([]),
  skills: z.array(z.string().max(80)).max(120).default([]),
  projects: z.array(project).max(25).default([]),
  certifications: z.array(z.string().max(300)).max(40).default([]),
});

function rowToProfile(row: {
  name: string | null; summary: string | null;
  educationJson: string; experienceJson: string;
  skillsJson: string; projectsJson: string; certsJson: string;
}): CandidateProfileData {
  const safe = <T,>(raw: string, fallback: T): T => {
    try { return JSON.parse(raw) as T; } catch { return fallback; }
  };
  return {
    name: row.name || "",
    summary: row.summary || "",
    education: safe(row.educationJson, []),
    experience: safe(row.experienceJson, []),
    skills: safe(row.skillsJson, []),
    projects: safe(row.projectsJson, []),
    certifications: safe(row.certsJson, []),
  };
}

export async function GET() {
  try {
    const userId = await requireUserId();
    const row = await prisma.candidateProfile.findUnique({ where: { userId } });
    const resume = await prisma.resume.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { fileName: true, createdAt: true },
    });

    return NextResponse.json({
      profile: row ? rowToProfile(row) : null,
      resume: resume ? { fileName: resume.fileName, uploadedAt: resume.createdAt } : null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    const userId = await requireUserId();
    const parsed = profileSchema.parse(await req.json());

    // Drop blank entries the editor may leave behind.
    const clean = {
      ...parsed,
      skills: parsed.skills.map((s) => s.trim()).filter(Boolean),
      education: parsed.education.map((s) => s.trim()).filter(Boolean),
      certifications: parsed.certifications.map((s) => s.trim()).filter(Boolean),
      projects: parsed.projects.filter((p) => p.name.trim() || p.description.trim()),
      experience: parsed.experience.filter((e) => e.company.trim() || e.title.trim()),
    };

    const data = {
      name: clean.name,
      summary: clean.summary,
      educationJson: JSON.stringify(clean.education),
      experienceJson: JSON.stringify(clean.experience),
      skillsJson: JSON.stringify(clean.skills),
      projectsJson: JSON.stringify(clean.projects),
      certsJson: JSON.stringify(clean.certifications),
    };

    await prisma.candidateProfile.upsert({
      where: { userId },
      create: { userId, ...data },
      update: data,
    });

    return NextResponse.json({ profile: clean });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.errors[0]?.message || "Invalid profile data" },
        { status: 400 },
      );
    }
    return handleApiError(err);
  }
}
