import Link from "next/link";
import { redirect } from "next/navigation";
import { getSessionUserId } from "@/lib/auth";
import { MODE_DEFINITIONS, INTERVIEW_MODES } from "@/lib/interviewModes";
import { Button, Card, Badge, Progress, ScoreRing } from "@/components/ui";
import { Nav } from "@/components/marketing/Nav";
import { Section, SectionHeading, Footer, Eyebrow } from "@/components/marketing/Chrome";
import { InterviewDemo } from "@/components/marketing/InterviewDemo";
import { Faq } from "@/components/marketing/Faq";

export default async function LandingPage() {
  // Signed-in visitors go straight to their dashboard.
  if (await getSessionUserId()) redirect("/home");

  return (
    <>
      <Nav />
      <main id="main">
        <Hero />
        <HowItWorks />
        <Features />
        <ResumeIntelligence />
        <Modes />
        <Analytics />
        <Benefits />
        <Faqs />
        <FinalCta />
      </main>
      <Footer />
    </>
  );
}

/* ===== 2. Hero + 3. Product demonstration ===== */

function Hero() {
  return (
    <Section className="pb-14 pt-12 sm:pt-16">
      <div className="grid items-center gap-12 lg:grid-cols-[1fr_1.05fr] lg:gap-14">
        <div>
          <Badge tone="accent" dot className="mb-5">Adaptive, resume-grounded interviews</Badge>

          <h1 className="text-balance text-4xl font-bold leading-[1.06] text-content sm:text-5xl lg:text-6xl">
            Prepare for the interview.{" "}
            <span className="text-accent">Not just the questions.</span>
          </h1>

          <p className="mt-5 max-w-xl text-pretty text-lg leading-relaxed text-content-secondary">
            An AI interviewer that understands your resume, challenges your
            knowledge, adapts to your answers, and helps you become
            interview-ready.
          </p>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/signup">
              <Button size="lg" className="w-full sm:w-auto">Start a free interview</Button>
            </Link>
            <a href="#demo">
              <Button size="lg" variant="secondary" className="w-full sm:w-auto">
                See how it adapts
              </Button>
            </a>
          </div>

          <dl className="mt-10 grid max-w-md grid-cols-3 gap-6 border-t border-line pt-6">
            {[
              { k: "5", v: "interview modes" },
              { k: "5", v: "scoring criteria" },
              { k: "0", v: "fixed question lists" },
            ].map((s) => (
              <div key={s.v}>
                <dt className="tabular text-2xl font-bold text-content">{s.k}</dt>
                <dd className="mt-0.5 text-sm text-content-tertiary">{s.v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div id="demo" className="scroll-mt-24">
          <InterviewDemo />
        </div>
      </div>
    </Section>
  );
}

/* ===== 4. How InterviewIQPlus works ===== */

const STEPS = [
  {
    n: "01", title: "Upload your resume",
    body: "Your PDF or DOCX is parsed into structured skills, projects, experience and certifications. You review and correct it before anything starts.",
  },
  {
    n: "02", title: "Choose the interview",
    body: "Pick a mode, a target role and a difficulty. The engine builds a competency plan from your background and the role you are aiming at.",
  },
  {
    n: "03", title: "Get interviewed, not quizzed",
    body: "Every answer is analysed. Thin explanations get probed, strong ones get harder questions, and unsupported claims get challenged.",
  },
  {
    n: "04", title: "Read the diagnosis",
    body: "A report scores each answer against explicit criteria, names what was missing, and turns recurring gaps into specific practice.",
  },
];

function HowItWorks() {
  return (
    <Section id="how" className="py-16 sm:py-20">
      <SectionHeading
        eyebrow="How it works"
        title="Four steps, and none of them are memorising answers"
        description="The interview is built from your own material, so the questions are ones you should be able to answer — and the gaps it finds are real."
      />
      <ol className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map((s) => (
          <li key={s.n}>
            <Card className="h-full p-5">
              <span className="tabular text-sm font-bold text-accent">{s.n}</span>
              <h3 className="mt-2.5 text-md font-semibold text-content">{s.title}</h3>
              <p className="mt-1.5 text-base leading-relaxed text-content-secondary">{s.body}</p>
            </Card>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/* ===== 5. Core features ===== */

const FEATURES = [
  {
    title: "Follow-ups from your actual words",
    body: "The next question is generated from the answer you just gave — the technology you named, the detail you skipped, the claim you did not support.",
    icon: <path d="M3 5h14M3 10h9M3 15h6" />,
  },
  {
    title: "Difficulty that moves with you",
    body: "Answer well and the questioning goes deeper into edge cases and alternatives. Struggle and it diagnoses the misconception instead of repeating itself.",
    icon: <path d="M3 16l4-6 4 3 6-9" />,
  },
  {
    title: "Claims get challenged",
    body: "Say a model reduces overfitting and you will be asked how. The point is to find out whether you understand what you listed on your resume.",
    icon: <path d="M10 2l7 4v5c0 4-3 6.5-7 7-4-.5-7-3-7-7V6z" />,
  },
  {
    title: "Scoring you can audit",
    body: "Five criteria, banded rubric anchors, and evidence from your answer attached to every score. The server computes the aggregate, not the model.",
    icon: <path d="M4 4h12v12H4zM7 12V9M10 12V7M13 12v-2" />,
  },
  {
    title: "No repeated questions",
    body: "Near-duplicate detection compares each generated question against everything already asked, so the session keeps moving forward.",
    icon: <path d="M7 7h9v9M4 4v9h9" />,
  },
  {
    title: "Honest when it degrades",
    body: "If the AI provider is unavailable, any locally scored answer is labelled as such. A fallback score is never dressed up as a real evaluation.",
    icon: <path d="M10 2l8 14H2zM10 8v3M10 13.5v.5" />,
  },
];

function Features() {
  return (
    <Section id="features" className="py-16 sm:py-20">
      <SectionHeading
        eyebrow="Core features"
        title="Built around one behaviour: listening to the answer"
        description="Everything here exists to support adaptive questioning. Nothing is decoration."
      />
      <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map((f) => (
          <Card key={f.title} className="p-5">
            <span className="flex size-9 items-center justify-center rounded-lg bg-accent-subtle text-accent">
              <svg viewBox="0 0 20 20" className="size-[1.05rem]" fill="none" stroke="currentColor"
                strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {f.icon}
              </svg>
            </span>
            <h3 className="mt-3.5 text-md font-semibold text-content">{f.title}</h3>
            <p className="mt-1.5 text-base leading-relaxed text-content-secondary">{f.body}</p>
          </Card>
        ))}
      </div>
    </Section>
  );
}

/* ===== 7. Resume intelligence ===== */

function ResumeIntelligence() {
  return (
    <Section id="resume" className="py-16 sm:py-20">
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div>
          <Eyebrow>Resume intelligence</Eyebrow>
          <h2 className="text-balance text-3xl font-bold text-content sm:text-4xl">
            It reads what you wrote. It does not fill in the rest.
          </h2>
          <p className="mt-3.5 text-pretty text-lg leading-relaxed text-content-secondary">
            Extraction is structured and reviewable. The parser is instructed never
            to invent a project, employer or certification, and it separates what
            you stated explicitly from what is merely implied by a project
            description.
          </p>
          <ul className="mt-6 space-y-3">
            {[
              "Skills you listed, kept separate from skills inferred from projects",
              "Projects with their technologies and stated impact",
              "Education, experience and certifications",
              "Every extracted field editable before the interview begins",
            ].map((t) => (
              <li key={t} className="flex gap-2.5 text-base text-content-secondary">
                <svg viewBox="0 0 16 16" className="mt-0.5 size-4 shrink-0 text-success" fill="currentColor" aria-hidden="true">
                  <path d="M8 1a7 7 0 100 14A7 7 0 008 1zm3.03 5.28l-3.5 4.5a.75.75 0 01-1.12.07l-2-2a.75.75 0 111.06-1.06l1.4 1.4 2.98-3.84a.75.75 0 011.18.93z" />
                </svg>
                {t}
              </li>
            ))}
          </ul>
        </div>

        <Card className="overflow-hidden">
          <div className="border-b border-line bg-surface-sunken/70 px-4 py-2.5">
            <p className="text-sm font-semibold text-content-secondary">Extracted profile · review before starting</p>
          </div>
          <div className="space-y-4 p-5">
            <div>
              <p className="text-2xs font-bold uppercase tracking-[0.12em] text-content-tertiary">Skills</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {["Python", "scikit-learn", "SQL", "Pandas", "Computer Vision", "OpenCV"].map((s) => (
                  <Badge key={s} tone="neutral">{s}</Badge>
                ))}
                <Badge tone="warning">NumPy · inferred</Badge>
              </div>
            </div>
            <div className="border-t border-line pt-4">
              <p className="text-2xs font-bold uppercase tracking-[0.12em] text-content-tertiary">Project</p>
              <p className="mt-1.5 text-base font-semibold text-content">Student Placement Prediction System</p>
              <p className="mt-1 text-base leading-relaxed text-content-secondary">
                Classification model predicting placement outcomes from academic and
                skill features.
              </p>
            </div>
            <div className="rounded-lg border border-info/25 bg-info-subtle px-3.5 py-2.5">
              <p className="text-sm leading-relaxed text-content-secondary">
                <span className="font-semibold text-info">Inferred, not claimed.</span>{" "}
                NumPy was not listed in your skills — it was implied by a project.
                It will not be treated as verified experience.
              </p>
            </div>
          </div>
        </Card>
      </div>
    </Section>
  );
}

/* ===== 9. Interview modes (real definitions) ===== */

function Modes() {
  return (
    <Section id="modes" className="py-16 sm:py-20">
      <SectionHeading
        eyebrow="Interview modes"
        title="Five modes, five different rubrics"
        description="The mode does not just change the questions — it changes what counts as a good answer. An HR response is never graded on technical correctness."
      />
      <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {INTERVIEW_MODES.map((id) => {
          const m = MODE_DEFINITIONS[id];
          const top = Object.entries(m.weights).sort((a, b) => b[1] - a[1])[0];
          return (
            <Card key={id} className="flex h-full flex-col p-5">
              <div className="flex items-start justify-between gap-3">
                <h3 className="text-md font-semibold text-content">{m.label}</h3>
                {m.requiresResume && <Badge tone="info">Resume</Badge>}
              </div>
              <p className="mt-1.5 flex-1 text-base leading-relaxed text-content-secondary">
                {m.description}
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {m.focus.map((f) => (
                  <span key={f} className="rounded-md bg-surface-hover px-2 py-0.5 text-xs font-medium text-content-secondary">
                    {f}
                  </span>
                ))}
              </div>
              <div className="mt-4 border-t border-line pt-3.5">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-content-tertiary">Weighted most heavily</span>
                  <span className="tabular font-semibold text-content">
                    {Math.round(top[1] * 100)}%
                  </span>
                </div>
                <p className="mt-0.5 text-sm font-medium capitalize text-accent">
                  {top[0].replace(/([A-Z])/g, " $1").toLowerCase()}
                </p>
              </div>
            </Card>
          );
        })}
      </div>
    </Section>
  );
}

/* ===== 8. Performance analytics preview ===== */

const CRITERIA = [
  { label: "Technical accuracy", value: 74 },
  { label: "Conceptual understanding", value: 68 },
  { label: "Depth of explanation", value: 52 },
  { label: "Relevance", value: 86 },
  { label: "Communication clarity", value: 79 },
];

function Analytics() {
  return (
    <Section id="analytics" className="py-16 sm:py-20">
      <SectionHeading
        eyebrow="Reports and progress"
        title="A diagnosis, not a grade"
        description="Every score carries the evidence behind it, and recurring weaknesses across interviews become the thing you practise next."
      />

      <div className="mt-12 grid gap-5 lg:grid-cols-[auto_1fr]">
        <Card className="flex flex-col items-center justify-center gap-4 p-7">
          <ScoreRing score={71} label="Example overall score, 71 out of 100" />
          <div className="text-center">
            <p className="text-md font-semibold text-content">Resume-Based · ML Engineer</p>
            <p className="mt-0.5 text-sm text-content-tertiary">9 questions · 4 follow-ups</p>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="text-md font-semibold text-content">Criterion breakdown</h3>
          <dl className="mt-5 space-y-4">
            {CRITERIA.map((c) => (
              <div key={c.label}>
                <div className="mb-1.5 flex items-baseline justify-between gap-3">
                  <dt className="text-base text-content-secondary">{c.label}</dt>
                  <dd className="tabular text-base font-semibold text-content">{c.value}</dd>
                </div>
                <Progress
                  value={c.value}
                  label={c.label}
                  tone={c.value >= 75 ? "success" : c.value >= 50 ? "warning" : "danger"}
                />
              </div>
            ))}
          </dl>

          <div className="mt-6 rounded-lg border border-warning/25 bg-warning-subtle px-4 py-3">
            <p className="text-sm font-semibold text-warning">Recurring weakness</p>
            <p className="mt-1 text-base leading-relaxed text-content-secondary">
              Depth of explanation has scored below 60 in three consecutive
              interviews, concentrated on database indexing and model evaluation.
            </p>
          </div>
        </Card>
      </div>

      <p className="mt-4 text-center text-sm text-content-tertiary">
        Illustrative figures. Your dashboard is computed entirely from your own interview records.
      </p>
    </Section>
  );
}

/* ===== 10. Benefits ===== */

function Benefits() {
  return (
    <Section className="py-16 sm:py-20">
      <div className="rounded-2xl border border-line bg-surface-sunken/60 p-8 sm:p-12">
        <SectionHeading
          eyebrow="Why it works"
          title="The gap it closes"
          description="Most preparation makes you fluent at reciting. Interviews test whether you can defend what you said."
        />
        <div className="mt-10 grid gap-5 sm:grid-cols-3">
          {[
            { t: "You find the gaps first", b: "Better to discover that you cannot explain your own project in practice than in the room." },
            { t: "You learn to be questioned", b: "Being pushed on an answer is a skill. It gets easier once it is familiar." },
            { t: "You practise what is weak", b: "Recommendations come from your actual recurring weaknesses, not a generic syllabus." },
          ].map((x) => (
            <div key={x.t}>
              <h3 className="text-md font-semibold text-content">{x.t}</h3>
              <p className="mt-1.5 text-base leading-relaxed text-content-secondary">{x.b}</p>
            </div>
          ))}
        </div>
      </div>
    </Section>
  );
}

/* ===== 11. FAQ ===== */

function Faqs() {
  return (
    <Section id="faq" className="py-16 sm:py-20">
      <SectionHeading eyebrow="FAQ" title="Questions people ask first" />
      <Faq />
    </Section>
  );
}

/* ===== 12. Final CTA ===== */

function FinalCta() {
  return (
    <Section className="py-16 sm:py-20">
      <div className="relative overflow-hidden rounded-2xl bg-ink-800 px-8 py-14 text-center dark:bg-surface-raised dark:ring-1 dark:ring-line-strong sm:px-12">
        <h2 className="text-balance text-3xl font-bold text-white dark:text-content sm:text-4xl">
          Find out what you can actually explain
        </h2>
        <p className="mx-auto mt-3.5 max-w-xl text-pretty text-lg leading-relaxed text-white/70 dark:text-content-secondary">
          Upload a resume, pick a mode, and get interviewed by something that
          reads your answers.
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link href="/signup">
            <Button size="lg" className="w-full sm:w-auto">Create your account</Button>
          </Link>
          <Link href="/login">
            <Button
              size="lg"
              variant="secondary"
              className="w-full border-white/20 bg-white/10 text-white hover:bg-white/15 dark:border-line-strong dark:bg-surface dark:text-content sm:w-auto"
            >
              I already have one
            </Button>
          </Link>
        </div>
        <p className="mt-6 text-sm text-white/50 dark:text-content-tertiary">
          Don&apos;t just prepare answers. Prepare to be interviewed.
        </p>
      </div>
    </Section>
  );
}
