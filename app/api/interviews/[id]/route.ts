import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { requireUserId } from "@/lib/auth";
import { handleApiError } from "@/lib/apiError";
import { DEFAULT_MAX_QUESTIONS } from "@/lib/interviewOrchestrator";
import type { InterviewPlan } from "@/lib/types";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();
    const interview = await prisma.interview.findFirstOrThrow({
      where: { id: params.id, userId },
      include: { questions: { include: { answer: true }, orderBy: { orderIndex: "asc" } } },
    });

    const plan: InterviewPlan = JSON.parse(interview.planJson || "{}");
    const totalTarget = plan.competencies?.reduce((sum, c) => sum + c.targetQuestions, 0) ?? 0;

    const lastQuestion = interview.questions[interview.questions.length - 1];
    const awaitingAnswer = lastQuestion && !lastQuestion.answer ? lastQuestion : null;

    return NextResponse.json({
      id: interview.id,
      status: interview.status,
      targetRole: interview.targetRole,
      experienceLevel: interview.experienceLevel,
      interviewType: interview.interviewType,
      progress: { current: interview.questionNumber, estimatedTotal: Math.min(totalTarget, DEFAULT_MAX_QUESTIONS) },
      currentQuestion: awaitingAnswer
        ? { id: awaitingAnswer.id, text: awaitingAnswer.text, competency: awaitingAnswer.competency, type: awaitingAnswer.type }
        : null,
      history: interview.questions
        .filter((q: (typeof interview.questions)[number]) => q.answer)
        .map((q: (typeof interview.questions)[number]) => ({
          question: q.text,
          competency: q.competency,
          type: q.type,
          answer: q.answer!.text,
        })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

/**
 * Delete an interview and everything hanging off it.
 *
 * Scoped by `userId` in the initial lookup, so one user can never delete
 * another's interview even with a valid id. Deletion is permanent and the UI
 * confirms before calling this.
 *
 * Children are removed explicitly and in dependency order inside a transaction:
 * the schema declares no cascade, so deleting the parent alone would fail on
 * the foreign keys and could otherwise leave orphaned answers behind.
 */
export async function DELETE(_req: Request, { params }: { params: { id: string } }) {
  try {
    const userId = await requireUserId();

    const interview = await prisma.interview.findFirst({
      where: { id: params.id, userId },
      select: { id: true, questions: { select: { id: true } } },
    });
    if (!interview) {
      return NextResponse.json({ error: "Interview not found" }, { status: 404 });
    }

    const questionIds = interview.questions.map((q: { id: string }) => q.id);

    await prisma.$transaction([
      prisma.interviewAnswer.deleteMany({ where: { questionId: { in: questionIds } } }),
      prisma.interviewFeedback.deleteMany({ where: { interviewId: interview.id } }),
      prisma.interviewQuestion.deleteMany({ where: { interviewId: interview.id } }),
      prisma.interview.delete({ where: { id: interview.id } }),
    ]);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
