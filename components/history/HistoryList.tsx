"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, Card, CardContent, Badge, Input, Select, EmptyState, Alert } from "@/components/ui";
import { INTERVIEW_MODES, MODE_DEFINITIONS } from "@/lib/interviewModes";
import type { InterviewListItem } from "@/lib/analytics";

export function HistoryList({ items }: { items: InterviewListItem[] }) {
  const router = useRouter();
  const [q, setQ] = React.useState("");
  const [mode, setMode] = React.useState("ALL");
  const [status, setStatus] = React.useState("ALL");
  const [pendingDelete, setPendingDelete] = React.useState<string | null>(null);
  const [deleting, setDeleting] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const filtered = items.filter((i) => {
    if (mode !== "ALL" && i.mode !== mode) return false;
    if (status !== "ALL" && i.status !== status) return false;
    if (q.trim()) {
      const hay = `${i.targetRole} ${i.modeLabel}`.toLowerCase();
      if (!hay.includes(q.trim().toLowerCase())) return false;
    }
    return true;
  });

  async function remove(id: string) {
    setDeleting(id);
    setError(null);
    try {
      const res = await fetch(`/api/interviews/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Could not delete that interview.");
        setDeleting(null);
        return;
      }
      setPendingDelete(null);
      setDeleting(null);
      router.refresh();
    } catch {
      setError("Could not reach the server.");
      setDeleting(null);
    }
  }

  if (items.length === 0) {
    return (
      <Card>
        <EmptyState
          title="No interviews yet"
          description="Completed interviews and their reports will be listed here."
          action={<Link href="/interview/new"><Button>Start an interview</Button></Link>}
        />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {error && <Alert tone="danger">{error}</Alert>}

      {/* Filters in one row above the list. */}
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          placeholder="Search by role"
          aria-label="Search interviews by role"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="sm:max-w-xs"
        />
        <Select aria-label="Filter by mode" value={mode} onChange={(e) => setMode(e.target.value)} className="sm:w-56">
          <option value="ALL">All modes</option>
          {INTERVIEW_MODES.map((m) => (
            <option key={m} value={m}>{MODE_DEFINITIONS[m].label}</option>
          ))}
        </Select>
        <Select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="sm:w-44">
          <option value="ALL">All statuses</option>
          <option value="COMPLETED">Completed</option>
          <option value="IN_PROGRESS">In progress</option>
          <option value="CREATED">Not started</option>
        </Select>
      </div>

      <p className="text-sm text-content-tertiary" aria-live="polite">
        {filtered.length} of {items.length} interview{items.length === 1 ? "" : "s"}
      </p>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState title="Nothing matches" description="Try a different search or clear the filters." />
        </Card>
      ) : (
        <ul className="space-y-3">
          {filtered.map((i) => (
            <li key={i.id}>
              <Card>
                <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-md font-semibold text-content">{i.targetRole}</h2>
                      <Badge>{i.modeLabel}</Badge>
                      {i.status !== "COMPLETED" && (
                        <Badge tone="info">{i.status.toLowerCase().replace("_", " ")}</Badge>
                      )}
                      {i.reportSource && i.reportSource !== "ai" && (
                        <Badge tone="warning" dot>Not AI-scored</Badge>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-content-tertiary">
                      {new Date(i.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                      {" · "}{i.difficulty.toLowerCase()}
                      {" · "}{i.questionCount} answered
                      {" · "}{i.durationMinutes} min
                    </p>
                  </div>

                  <div className="flex shrink-0 items-center gap-3">
                    {i.overallScore !== null && (
                      <div className="text-right">
                        <p className="tabular text-2xl font-bold leading-none text-content">{i.overallScore}</p>
                        <p className="text-2xs text-content-tertiary">/ 100</p>
                      </div>
                    )}
                    <Link href={i.status === "COMPLETED" ? `/interview/${i.id}/feedback` : `/interview/${i.id}`}>
                      <Button variant="secondary" size="sm">
                        {i.status === "COMPLETED" ? "View report" : "Resume"}
                      </Button>
                    </Link>
                    <Button
                      variant="ghost"
                      size="sm"
                      iconOnly
                      aria-label={`Delete interview for ${i.targetRole}`}
                      onClick={() => setPendingDelete(i.id)}
                    >
                      <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                        <path d="M4 6h12M8 6V4h4v2M6 6l.7 10h6.6L14 6" />
                      </svg>
                    </Button>
                  </div>
                </CardContent>

                {pendingDelete === i.id && (
                  <div className="flex flex-col gap-3 border-t border-line bg-danger-subtle px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                    <p className="text-base text-content-secondary">
                      Delete this interview and its report? This cannot be undone.
                    </p>
                    <div className="flex gap-2">
                      <Button variant="ghost" size="sm" onClick={() => setPendingDelete(null)}>Cancel</Button>
                      <Button variant="danger" size="sm" loading={deleting === i.id} onClick={() => remove(i.id)}>
                        Delete permanently
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
