import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db";
import { getSessionUserId } from "@/lib/auth";
import { getDashboardData, CRITERION_LABELS, type CriterionAverages } from "@/lib/analytics";
import { AppShell, PageHeader } from "@/components/app/AppShell";
import { TrendChart } from "@/components/charts/TrendChart";
import {
  Button, Card, CardContent, Badge, Alert, Progress, ScoreRing, EmptyState,
} from "@/components/ui";

export const metadata: Metadata = { title: "Dashboard" };
export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const userId = await getSessionUserId();
  if (!userId) redirect("/login");

  const [user, data] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { email: true } }),
    getDashboardData(userId),
  ]);

  const firstName = (user?.email || "").split("@")[0];
  const noInterviews = data.totals.interviews === 0;

  return (
    <AppShell email={user?.email}>
      <PageHeader
        title={`Welcome back, ${firstName}`}
        description={
          noInterviews
            ? "Upload a resume and run your first interview to start building a picture of where you stand."
            : "Everything below is computed from your own interviews."
        }
        action={
          <Link href="/interview/new">
            <Button size="lg">Start an interview</Button>
          </Link>
        }
      />

      {!data.hasProfile && (
        <Alert tone="warning" title="No resume on file" className="mb-6">
          Resume-based and project interviews need one.{" "}
          <Link href="/resume" className="font-semibold underline">Upload yours</Link>.
        </Alert>
      )}

      {data.hasDegradedReports && (
        <Alert tone="info" title="Some reports were not written by the AI" className="mb-6">
          At least one of your reports was assembled locally because the AI
          provider was unavailable. Those are marked in your history.
        </Alert>
      )}

      {/* ---- Stat tiles. Hero numbers, no decorative plots. ---- */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Interviews" value={data.totals.interviews} />
        <Stat label="Completed" value={data.totals.completed} />
        <Stat label="Questions answered" value={data.totals.questionsAnswered} />
        <Stat
          label="Average score"
          value={data.averageScore ?? "—"}
          suffix={data.averageScore !== null ? "/ 100" : undefined}
        />
      </div>

      {noInterviews ? (
        <Card className="mt-6">
          <EmptyState
            title="No interviews yet"
            description="Once you complete one, your scores, recurring weak areas and recommended practice appear here."
            icon={
              <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                <path d="M3 5h14M3 10h9M3 15h6" />
              </svg>
            }
            action={
              <Link href={data.hasProfile ? "/interview/new" : "/resume"}>
                <Button>{data.hasProfile ? "Start your first interview" : "Upload your resume"}</Button>
              </Link>
            }
          />
        </Card>
      ) : (
        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          {/* ---- Trend ---- */}
          <Card className="lg:col-span-2">
            <CardContent>
              <h2 className="text-lg font-semibold text-content">Overall score over time</h2>
              {data.trend.length >= 2 ? (
                <TrendChart points={data.trend} className="mt-4" />
              ) : (
                <p className="mt-3 text-base text-content-secondary">
                  Complete a second interview and a trend line will appear here.
                </p>
              )}
            </CardContent>
          </Card>

          {/* ---- Latest score ---- */}
          <Card>
            <CardContent className="flex h-full flex-col items-center justify-center gap-4">
              {data.averageScore !== null ? (
                <>
                  <ScoreRing score={data.averageScore} label={`Average score ${data.averageScore} out of 100`} />
                  <p className="text-center text-base text-content-secondary">
                    Average across {data.totals.completed}{" "}
                    completed interview{data.totals.completed === 1 ? "" : "s"}
                  </p>
                </>
              ) : (
                <p className="text-center text-base text-content-secondary">
                  No completed interview yet.
                </p>
              )}
            </CardContent>
          </Card>

          {/* ---- Criterion breakdown ---- */}
          {data.criteria && (
            <Card className="lg:col-span-2">
              <CardContent>
                <h2 className="text-lg font-semibold text-content">Skill breakdown</h2>
                <p className="mt-1 text-base text-content-secondary">
                  Averaged across every completed interview.
                </p>
                <dl className="mt-5 space-y-4">
                  {(Object.keys(CRITERION_LABELS) as (keyof CriterionAverages)[]).map((k) => {
                    const v = data.criteria![k];
                    return (
                      <div key={k}>
                        <div className="mb-1.5 flex items-baseline justify-between gap-3">
                          <dt className="text-base text-content-secondary">{CRITERION_LABELS[k]}</dt>
                          <dd className="tabular text-base font-semibold text-content">{v}</dd>
                        </div>
                        <Progress
                          value={v}
                          label={CRITERION_LABELS[k]}
                          tone={v >= 75 ? "success" : v >= 50 ? "warning" : "danger"}
                        />
                      </div>
                    );
                  })}
                </dl>
              </CardContent>
            </Card>
          )}

          {/* ---- Recurring weaknesses ---- */}
          <Card>
            <CardContent>
              <h2 className="text-lg font-semibold text-content">Needs work</h2>
              {data.recurringWeakAreas.length > 0 ? (
                <ul className="mt-4 space-y-3">
                  {data.recurringWeakAreas.map((w) => (
                    <li key={w.criterion} className="rounded-lg border border-chart-warn/25 bg-warning-subtle px-3.5 py-2.5">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-base font-semibold text-content">{w.criterion}</p>
                        <span className="tabular text-base font-bold text-chart-warn">{w.average}</span>
                      </div>
                      <p className="mt-0.5 text-sm text-content-secondary">
                        Below 60 across {w.interviews} interviews
                      </p>
                    </li>
                  ))}
                </ul>
              ) : data.totals.completed < 2 ? (
                <p className="mt-3 text-base text-content-secondary">
                  A pattern needs at least two completed interviews.
                </p>
              ) : (
                <p className="mt-3 text-base text-content-secondary">
                  No criterion is averaging below 60. Keep going.
                </p>
              )}
            </CardContent>
          </Card>

          {/* ---- Strengths / weaknesses ---- */}
          {(data.strengths.length > 0 || data.weaknesses.length > 0) && (
            <Card className="lg:col-span-2">
              <CardContent className="grid gap-6 sm:grid-cols-2">
                <div>
                  <h3 className="text-md font-semibold text-content">Repeated strengths</h3>
                  <ul className="mt-3 space-y-2">
                    {data.strengths.length === 0 && (
                      <li className="text-base text-content-tertiary">Nothing recurring yet.</li>
                    )}
                    {data.strengths.map((s) => (
                      <li key={s.text} className="flex items-start gap-2 text-base text-content-secondary">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-chart-good" aria-hidden="true" />
                        <span>{s.text}{s.count > 1 && <span className="text-content-tertiary"> ×{s.count}</span>}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="text-md font-semibold text-content">Repeated gaps</h3>
                  <ul className="mt-3 space-y-2">
                    {data.weaknesses.length === 0 && (
                      <li className="text-base text-content-tertiary">Nothing recurring yet.</li>
                    )}
                    {data.weaknesses.map((s) => (
                      <li key={s.text} className="flex items-start gap-2 text-base text-content-secondary">
                        <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-chart-bad" aria-hidden="true" />
                        <span>{s.text}{s.count > 1 && <span className="text-content-tertiary"> ×{s.count}</span>}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
          )}

          {/* ---- Recommendations ---- */}
          {data.recommendations.length > 0 && (
            <Card>
              <CardContent>
                <h2 className="text-lg font-semibold text-content">Practise next</h2>
                <ul className="mt-4 space-y-3">
                  {data.recommendations.slice(0, 4).map((r, i) => (
                    <li key={i} className="border-b border-line pb-3 last:border-0 last:pb-0">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-base font-semibold text-content">{r.concept}</p>
                        {r.priority === "high" && <Badge tone="danger">High</Badge>}
                      </div>
                      {r.practiceTask && (
                        <p className="mt-1 text-sm text-content-secondary">{r.practiceTask}</p>
                      )}
                    </li>
                  ))}
                </ul>
              </CardContent>
            </Card>
          )}

          {/* ---- Recent ---- */}
          <Card className="lg:col-span-3">
            <CardContent>
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-semibold text-content">Recent interviews</h2>
                <Link href="/history" className="text-base font-semibold text-accent hover:underline">
                  View all
                </Link>
              </div>
              <ul className="mt-4 divide-y divide-line">
                {data.recent.map((i) => (
                  <li key={i.id}>
                    <Link
                      href={i.status === "COMPLETED" ? `/interview/${i.id}/feedback` : `/interview/${i.id}`}
                      className="-mx-2 flex items-center justify-between gap-4 rounded-lg px-2 py-3 transition-colors hover:bg-surface-hover"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-base font-semibold text-content">{i.targetRole}</p>
                        <p className="mt-0.5 text-sm text-content-tertiary">
                          {i.modeLabel} · {new Date(i.createdAt).toLocaleDateString()} · {i.questionCount} answered
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">
                        {i.reportSource && i.reportSource !== "ai" && (
                          <Badge tone="warning">Not AI-scored</Badge>
                        )}
                        {i.status !== "COMPLETED" && <Badge tone="info">{i.status.toLowerCase().replace("_", " ")}</Badge>}
                        {i.overallScore !== null && (
                          <span className="tabular text-lg font-bold text-content">{i.overallScore}</span>
                        )}
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </CardContent>
          </Card>
        </div>
      )}
    </AppShell>
  );
}

function Stat({ label, value, suffix }: { label: string; value: number | string; suffix?: string }) {
  return (
    <Card className="p-5">
      <p className="text-sm font-medium text-content-tertiary">{label}</p>
      <p className="tabular mt-1.5 text-3xl font-bold text-content">
        {value}
        {suffix && <span className="ml-1 text-base font-medium text-content-tertiary">{suffix}</span>}
      </p>
    </Card>
  );
}
