import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSessionUserId } from "@/lib/auth";
import { AppShell, PageHeader } from "@/components/app/AppShell";
import { InterviewSetup } from "@/components/interview/InterviewSetup";

export const metadata: Metadata = { title: "New interview" };
export const dynamic = "force-dynamic";

export default async function NewInterviewPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  const [user, profile] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    prisma.candidateProfile.findUnique({ where: { userId }, select: { id: true } }),
  ]);

  return (
    <AppShell email={user?.email}>
      <PageHeader
        title="Set up your interview"
        description="Pick what you want to be tested on. The engine builds a competency plan from your choices and your resume."
      />
      <div className="max-w-4xl">
        <InterviewSetup hasResume={!!profile} />
      </div>
    </AppShell>
  );
}
