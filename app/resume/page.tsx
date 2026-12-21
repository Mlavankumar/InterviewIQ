import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSessionUserId } from "@/lib/auth";
import { AppShell, PageHeader } from "@/components/app/AppShell";
import { ResumeManager } from "@/components/resume/ResumeManager";
import type { CandidateProfileData } from "@/lib/types";

export const metadata: Metadata = { title: "Resume" };
export const dynamic = "force-dynamic";

export default async function ResumePage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  const [user, row, resume] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    prisma.candidateProfile.findUnique({ where: { userId } }),
    prisma.resume.findFirst({
      where: { userId },
      orderBy: { createdAt: "desc" },
      select: { fileName: true, createdAt: true },
    }),
  ]);

  const safe = <T,>(raw: string, fallback: T): T => {
    try { return JSON.parse(raw) as T; } catch { return fallback; }
  };

  const profile: CandidateProfileData | null = row
    ? {
        name: row.name || "",
        summary: row.summary || "",
        education: safe(row.educationJson, []),
        experience: safe(row.experienceJson, []),
        skills: safe(row.skillsJson, []),
        projects: safe(row.projectsJson, []),
        certifications: safe(row.certsJson, []),
      }
    : null;

  return (
    <AppShell email={user?.email}>
      <PageHeader
        title="Your resume"
        description="Everything the interviewer knows about you comes from here. Upload a file, then check what was extracted."
      />
      <div className="max-w-3xl">
        <ResumeManager
          initialProfile={profile}
          initialResume={
            resume ? { fileName: resume.fileName, uploadedAt: resume.createdAt.toISOString() } : null
          }
        />
      </div>
    </AppShell>
  );
}
