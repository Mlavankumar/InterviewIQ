import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSessionUserId } from "@/lib/auth";
import { getInterviewHistory } from "@/lib/analytics";
import { AppShell, PageHeader } from "@/components/app/AppShell";
import { HistoryList } from "@/components/history/HistoryList";

export const metadata: Metadata = { title: "Interview history" };
export const dynamic = "force-dynamic";

export default async function HistoryPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  const [user, items] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    getInterviewHistory(userId),
  ]);

  return (
    <AppShell email={user?.email}>
      <PageHeader
        title="Interview history"
        description="Every interview on your account. Only you can see these."
      />
      <HistoryList items={items} />
    </AppShell>
  );
}
