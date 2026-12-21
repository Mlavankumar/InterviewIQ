import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { buildInterviewPlan } from "@/lib/ai/interviewPlanner";
import { INTERVIEW_MODES, DIFFICULTIES } from "@/lib/interviewModes";
import { handleApiError, tooManyRequests } from "@/lib/apiError";
import { rateLimit, LIMITS } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

/*
 * `interviewType` was `z.string().min(1)` — literally any non-empty string
 * passed, and the shipped UI only ever sent the single hardcoded value
 * "AI Mock Interview". It is now constrained to the five real modes, so an
 * interview cannot be created in a mode the evaluation layer has no rubric for.
 */
const schema = z.object({
  targetRole: z.string().min(1).max(120),
  experienceLevel: z.string().min(1).max(60),
  interviewType: z.enum(INTERVIEW_MODES),
  difficulty: z.enum(DIFFICULTIES).default("INTERMEDIATE"),
  durationMinutes: z.number().int().min(5).max(90).default(30),
  targetQuestionCount: z.number().int().min(3).max(25).default(10),
  rolePresetId: z.string().max(60).optional(),
  jobDescription: z.string().max(20_000).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const userId = await requireUserId();

    const rl = rateLimit(`interview:${userId}`, LIMITS.interviewCreate.limit, LIMITS.interviewCreate.windowMs);
    if (!rl.ok) return tooManyRequests(rl);

    const body = schema.parse(await req.json());

    const profileRow = await prisma.candidateProfile.findUnique({ where: { userId } });
    const needsResume = body.interviewType === "RESUME_BASED" || body.interviewType === "PROJECT_DEEP_DIVE";
    if (!profileRow && needsResume) {
      return NextResponse.json({ error: "Upload a resume before starting this type of interview" }, { status: 400 });
    }

    // Technical, HR and Mixed interviews work without a resume (the setup
    // screen says so); they simply are not grounded in the candidate's background.
    const profile = profileRow
      ? {
          name: profileRow.name || "",
          summary: profileRow.summary || "",
          education: JSON.parse(profileRow.educationJson),
          experience: JSON.parse(profileRow.experienceJson),
          skills: JSON.parse(profileRow.skillsJson),
          projects: JSON.parse(profileRow.projectsJson),
          certifications: JSON.parse(profileRow.certsJson),
        }
      : { name: "", summary: "", education: [], experience: [], skills: [], projects: [], certifications: [] };

    const plan = await buildInterviewPlan({
      targetRole: body.targetRole,
      experienceLevel: body.experienceLevel,
      interviewType: body.interviewType,
      durationMinutes: body.durationMinutes,
      profile,
    });

    const interview = await prisma.interview.create({
      data: {
        userId,
        targetRole: body.targetRole,
        experienceLevel: body.experienceLevel,
        interviewType: body.interviewType,
        difficulty: body.difficulty,
        durationMinutes: body.durationMinutes,
        targetQuestionCount: body.targetQuestionCount,
        planJson: JSON.stringify(plan),
      },
    });

    return NextResponse.json({ interviewId: interview.id, plan }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json(
        { error: err.errors[0]?.message || "Invalid input", field: err.errors[0]?.path.join(".") },
        { status: 400 },
      );
    }
    return handleApiError(err);
  }
}

export async function GET() {
  try {
    const userId = await requireUserId();
    const interviews = await prisma.interview.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: { feedback: true },
    });
    return NextResponse.json({
      interviews: interviews.map((i: (typeof interviews)[number]) => ({
        id: i.id,
        targetRole: i.targetRole,
        status: i.status,
        createdAt: i.createdAt,
        overallScore: i.feedback?.overallScore ?? null,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
