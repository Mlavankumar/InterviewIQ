"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Button, Card, CardContent, Badge, Alert, Input, Textarea, Field, EmptyState, Spinner,
} from "@/components/ui";
import { cn } from "@/lib/cn";
import type { CandidateProfileData } from "@/lib/types";

const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPTED = [".pdf", ".docx"];

type Status = "idle" | "uploading" | "parsing" | "saving";

export function ResumeManager({
  initialProfile, initialResume,
}: {
  initialProfile: CandidateProfileData | null;
  initialResume: { fileName: string; uploadedAt: string } | null;
}) {
  const router = useRouter();
  const [profile, setProfile] = React.useState(initialProfile);
  const [resume, setResume] = React.useState(initialResume);
  const [status, setStatus] = React.useState<Status>("idle");
  const [error, setError] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const busy = status !== "idle";

  async function upload(file: File) {
    setError(null);
    setSaved(false);

    // Validate client-side for instant feedback. The server re-checks all of
    // this; these are not the authority.
    const ext = "." + (file.name.split(".").pop() || "").toLowerCase();
    if (!ACCEPTED.includes(ext)) {
      setError(`Only PDF and DOCX files are supported.`);
      return;
    }
    if (file.size > MAX_BYTES) {
      setError(`That file is ${(file.size / 1024 / 1024).toFixed(1)} MB. The limit is 10 MB.`);
      return;
    }
    if (file.size === 0) {
      setError("That file is empty.");
      return;
    }

    const body = new FormData();
    body.append("file", file);

    try {
      // The server extracts text and parses within the same request.
      setStatus("parsing");
      const res = await fetch("/api/resume", { method: "POST", body });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setError(data.error || "Upload failed. Please try again.");
        setStatus("idle");
        return;
      }

      setProfile(data.profile);
      setResume({ fileName: file.name, uploadedAt: new Date().toISOString() });
      setStatus("idle");
      router.refresh();
    } catch {
      setError("Could not reach the server. Check your connection and try again.");
      setStatus("idle");
    }
  }

  async function save() {
    if (!profile) return;
    setStatus("saving");
    setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(profile),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Could not save your changes.");
        setStatus("idle");
        return;
      }
      setProfile(data.profile);
      setSaved(true);
      setStatus("idle");
      router.refresh();
    } catch {
      setError("Could not reach the server.");
      setStatus("idle");
    }
  }

  return (
    <div className="space-y-6">
      {error && <Alert tone="danger" title="Upload problem">{error}</Alert>}
      {saved && <Alert tone="success">Profile saved. Future interviews will use these details.</Alert>}

      <Card>
        <CardContent>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              const f = e.dataTransfer.files?.[0];
              if (f) void upload(f);
            }}
            className={cn(
              "rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors",
              dragging ? "border-accent bg-accent-subtle" : "border-line-strong bg-surface-sunken/40",
              busy && "opacity-70",
            )}
          >
            {busy && status !== "saving" ? (
              <div className="flex flex-col items-center gap-3">
                <Spinner className="size-6 text-accent" />
                <p className="text-md font-semibold text-content">Reading your resume…</p>
                <p className="text-base text-content-secondary">
                  Extracting skills, projects, education and experience.
                </p>
              </div>
            ) : (
              <>
                <div className="mx-auto mb-3 flex size-11 items-center justify-center rounded-xl border border-line bg-surface text-content-tertiary">
                  <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M10 13V3m0 0L6.5 6.5M10 3l3.5 3.5M3 13v2.5A1.5 1.5 0 004.5 17h11a1.5 1.5 0 001.5-1.5V13" />
                  </svg>
                </div>
                <p className="text-md font-semibold text-content">
                  {resume ? "Replace your resume" : "Drop your resume here"}
                </p>
                <p className="mt-1 text-base text-content-secondary">PDF or DOCX, up to 10 MB</p>
                <Button type="button" variant="secondary" className="mt-4" onClick={() => inputRef.current?.click()}>
                  Choose a file
                </Button>
                <input
                  ref={inputRef}
                  type="file"
                  accept=".pdf,.docx"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void upload(f);
                    e.target.value = "";
                  }}
                />
              </>
            )}
          </div>

          {resume && (
            <p className="mt-3 flex items-center gap-2 text-sm text-content-tertiary">
              <svg viewBox="0 0 16 16" className="size-3.5 text-success" fill="currentColor" aria-hidden="true">
                <path d="M8 1a7 7 0 100 14A7 7 0 008 1zm3.03 5.28l-3.5 4.5a.75.75 0 01-1.12.07l-2-2a.75.75 0 111.06-1.06l1.4 1.4 2.98-3.84a.75.75 0 011.18.93z" />
              </svg>
              Current: <span className="font-medium text-content-secondary">{resume.fileName}</span>
            </p>
          )}
        </CardContent>
      </Card>

      {!profile ? (
        <Card>
          <EmptyState
            title="No profile yet"
            description="Upload a resume and the extracted details will appear here for you to review before any interview uses them."
            icon={
              <svg viewBox="0 0 20 20" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M5 2h7l3 3v13H5zM12 2v4h3" />
              </svg>
            }
          />
        </Card>
      ) : (
        <ProfileEditor
          profile={profile}
          onChange={(p) => { setProfile(p); setSaved(false); }}
          onSave={save}
          saving={status === "saving"}
        />
      )}
    </div>
  );
}

function ProfileEditor({
  profile, onChange, onSave, saving,
}: {
  profile: CandidateProfileData;
  onChange: (p: CandidateProfileData) => void;
  onSave: () => void;
  saving: boolean;
}) {
  const set = <K extends keyof CandidateProfileData>(k: K, v: CandidateProfileData[K]) =>
    onChange({ ...profile, [k]: v });

  return (
    <Card>
      <CardContent className="space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-content">Review what was extracted</h2>
            <p className="mt-1 text-base text-content-secondary">
              Correct anything the parser got wrong. Interview questions are built
              from exactly these details.
            </p>
          </div>
          <Badge tone="info">Editable</Badge>
        </div>

        <Field label="Name" htmlFor="p-name">
          <Input id="p-name" value={profile.name} onChange={(e) => set("name", e.target.value)} />
        </Field>

        <Field label="Summary" htmlFor="p-summary" help="One or two sentences describing you.">
          <Textarea id="p-summary" value={profile.summary} onChange={(e) => set("summary", e.target.value)} />
        </Field>

        <TagEditor
          label="Skills"
          help="These drive technical question selection. Remove anything you would not want to be asked about."
          values={profile.skills}
          onChange={(v) => set("skills", v)}
          placeholder="Add a skill and press Enter"
        />

        <TagEditor
          label="Education"
          values={profile.education}
          onChange={(v) => set("education", v)}
          placeholder="e.g. B.Tech Computer Science, 2026"
        />

        <TagEditor
          label="Certifications"
          values={profile.certifications}
          onChange={(v) => set("certifications", v)}
          placeholder="Add a certification"
        />

        {profile.projects.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-semibold text-content">Projects</p>
            <div className="space-y-3">
              {profile.projects.map((pr, i) => (
                <div key={i} className="rounded-lg border border-line bg-surface-sunken/40 p-4">
                  <Input
                    aria-label={`Project ${i + 1} name`}
                    className="font-semibold"
                    value={pr.name}
                    onChange={(e) => {
                      const next = [...profile.projects];
                      next[i] = { ...pr, name: e.target.value };
                      set("projects", next);
                    }}
                  />
                  <Textarea
                    aria-label={`Project ${i + 1} description`}
                    className="mt-2 min-h-[4.5rem]"
                    value={pr.description}
                    onChange={(e) => {
                      const next = [...profile.projects];
                      next[i] = { ...pr, description: e.target.value };
                      set("projects", next);
                    }}
                  />
                  {pr.technologies.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {pr.technologies.map((t) => <Badge key={t}>{t}</Badge>)}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {profile.experience.length > 0 && (
          <div>
            <p className="mb-2 text-sm font-semibold text-content">Experience</p>
            <div className="space-y-2">
              {profile.experience.map((ex, i) => (
                <div key={i} className="rounded-lg border border-line bg-surface-sunken/40 p-4">
                  <p className="text-md font-semibold text-content">{ex.title || "Untitled role"}</p>
                  <p className="text-base text-content-secondary">
                    {[ex.company, ex.duration].filter(Boolean).join(" · ") || "No company listed"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-center gap-3 border-t border-line pt-5">
          <Button onClick={onSave} loading={saving}>Save profile</Button>
          <p className="text-sm text-content-tertiary">Saved details are used for every new interview.</p>
        </div>
      </CardContent>
    </Card>
  );
}

function TagEditor({
  label, values, onChange, placeholder, help,
}: {
  label: string; values: string[]; onChange: (v: string[]) => void;
  placeholder?: string; help?: string;
}) {
  const [draft, setDraft] = React.useState("");

  const add = () => {
    const v = draft.trim();
    if (!v) return;
    if (!values.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...values, v]);
    setDraft("");
  };

  return (
    <div>
      <p className="mb-1.5 text-sm font-semibold text-content">{label}</p>
      {help && <p className="mb-2 text-sm text-content-tertiary">{help}</p>}
      <div className="flex flex-wrap gap-1.5">
        {values.map((v, i) => (
          <span key={`${v}-${i}`} className="inline-flex items-center gap-1 rounded-full bg-surface-hover py-1 pl-2.5 pr-1 text-sm font-medium text-content-secondary">
            {v}
            <button
              type="button"
              aria-label={`Remove ${v}`}
              onClick={() => onChange(values.filter((_, j) => j !== i))}
              className="inline-flex size-4 items-center justify-center rounded-full text-content-tertiary hover:bg-danger-subtle hover:text-danger"
            >
              <svg viewBox="0 0 12 12" className="size-2.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
                <path d="M3 3l6 6M9 3l-6 6" />
              </svg>
            </button>
          </span>
        ))}
        {values.length === 0 && <p className="text-sm text-content-tertiary">Nothing extracted.</p>}
      </div>
      <div className="mt-2 flex gap-2">
        <Input
          value={draft}
          placeholder={placeholder}
          aria-label={`Add ${label.toLowerCase()}`}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); add(); }
          }}
        />
        <Button type="button" variant="secondary" onClick={add}>Add</Button>
      </div>
    </div>
  );
}
