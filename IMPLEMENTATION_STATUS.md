# InterviewIQPlus — Implementation Status

**Last updated:** 2026-12-14 (Phases 1–4 complete; interview + report screens restyled)
**Workspace:** Linux cloud workspace, built from uploaded `InterviewIQPlus.zip`
**Baseline established:** yes — see "Verified baseline" below

---

## 0. Critical blockers

| # | Blocker | Impact | Owner | Status |
|---|---|---|---|---|
| B0 | ~~Prisma schema used a `/* */` block comment~~ — **FIXED.** Prisma's schema language only supports `//`. Validated with the official WASM validator at the exact engine commit. | ✅ CLOSED |
| B1 | `binaries.prisma.sh` blocked by network allowlist (sandbox-only; on a normal machine `prisma generate` works — verified 2026-12-19) | `prisma generate` fails → **0 tests can run, build fails, no DB access, no E2E** | **User** — allowlist the host | 🔴 OPEN |
| B2 | No AI provider API key (`.env` has placeholder `paste...`) | Cannot verify live question generation, answer analysis, or report generation. Mock mode only. | **User** — supply Gemini key | 🔴 OPEN |

Both are external to the code. Everything that does not depend on them is proceeding.

---

## 1. Verified baseline (actually executed)

| Command | Result |
|---|---|
| `npm install` | ✅ 240 packages, no vulnerabilities blocking |
| `npx prisma generate` | ❌ 403 Forbidden fetching engine binary |
| `npx tsc --noEmit` | ❌ **13 errors**, all in `lib/interviewOrchestrator.ts` |
| `npx vitest run` | ❌ **0 tests collected** — suite fails to import (`@prisma/client did not initialize`) |
| `npx vitest run tests/aiLayer.test.ts` | ✅ **21/21 passing** (added in Phase 2; Prisma-free by design) |
| `npx tsc --noEmit` *(after Phase 4)* | ✅ **0 errors** |
| `next dev` + Playwright, 7 viewport/theme combos | ✅ 0 console errors, 0 failed requests, 0 horizontal overflow |
| Theme persistence suite (Playwright) | ✅ **8/8 passing** |
| Route protection sweep (9 routes) | ✅ all correct — see Phase 4 |
| `@prisma/prisma-schema-wasm` validate (exact engine commit) | ✅ **PASS**, with a negative control reproducing the original P1012 |
| `npm run build` | ⛔ not attempted — blocked by B1 |

> The master prompt stated "34 mocked tests passing and TypeScript checking successfully."
> **Neither holds.** The repo has 9 tests (not 34), none can run, and typecheck fails with 13 errors.

### Database state (both copies)
`User: 2, Resume: 3, CandidateProfile: 0, Interview: 0, InterviewQuestion: 0, InterviewAnswer: 0, InterviewFeedback: 0`

**The application has never completed a single interview.** Every feature downstream of resume parsing is unverified at runtime.

---

## 2. Archive comparison (resolved)

Two copies shipped inside the archive:
- `InterviewIQPlus/` — newer `dev.db` (2 users / 3 resumes)
- `InterviewIQPlus/README.zip` — 177 MB nested backup, older `dev.db` (1 user / 1 resume)

**All source files byte-for-byte identical.** Only `prisma/dev.db` differs. No merge required.
Decision: outer copy is primary. Nested backup moved to `_backup/InterviewIQPlus-original-backup.zip`, out of the project tree.
Original `dev.db` preserved at `_backup/dev.db.original`. No destructive action taken.

---

## 3. Feature inventory

### A. Fully implemented and verified
*(empty — nothing can be runtime-verified until B1 is cleared)*

### A'. Implemented and code-reviewed, pending runtime verification
| Feature | File | Notes |
|---|---|---|
| AI provider abstraction | `lib/ai/provider.ts` | Gemini / OpenAI / Anthropic / mock behind one `complete()`. Cleanest module in repo. |
| Structured-output retry | `lib/ai/provider.ts` | `completeStructured()` re-prompts once on unparseable JSON. |
| Password hashing + JWT session | `lib/auth.ts` | bcrypt(10), `jose` HS256, httpOnly cookie, 7d expiry. Sound. |
| Server-side authz | `lib/auth.ts` | `getSessionUserId()` never trusts client IDs. Correct. |
| Prisma schema | `prisma/schema.prisma` | 7 models, correct relations, 1:1 feedback↔interview. |
| Resume text extraction | `lib/resumeExtract.ts` | PDF via pdf-parse, DOCX via mammoth. |
| Resume → structured profile | `lib/ai/resumeParser.ts` | Prompt explicitly says "Do not invent information". Good. |
| Adaptive orchestration | `lib/interviewOrchestrator.ts` | Competency selection, follow-up caps, near-duplicate detection. Real logic. |

### B. Partially implemented / needs work
| Feature | Problem |
|---|---|
| Answer evaluation | Works, but **no per-mode rubrics**. One rubric for all interview types. |
| Interview modes | Schema field exists; **only one hardcoded value** (`'AI Mock Interview'`). Validated as `z.string().min(1)` — any string passes. |
| Auth pages | Login is React; **signup redirects to a static HTML file**. |
| Middleware protection | Protects `/resume`, but real page is `/resume.html` — **not matched**. Auth bypass. |
| Tests | 9 exist and are well-designed; **none can execute**. |
| Rate limiting | Not present on auth or AI routes. |
| README | Documents voice interviews, microphone input, "Gemini Live and audio APIs" — **no such code exists**. |

### C. Missing entirely
Onboarding · dashboard analytics · interview history page · progress tracking across interviews · practice center · AI tutor · voice mode · coding environment · JD-based interviews · company presets · forgot/reset password · email verification · theme system (no dark mode at all) · design system · notification centre · settings · data export · account deletion · charts of any kind · `ARCHITECTURE.md` · `TEST_REPORT.md` · `DEPLOYMENT.md` · `.env.example`

---

## 4. Architectural defects found

| ID | Severity | Defect |
|---|---|---|
| **D1** | 🔴 Critical | **Silent AI→heuristic downgrade.** `processAnswer` catches AI failure and calls `localAnswerAnalysis`; `ensureFeedback` falls back to `buildLocalFeedback`. ~1,200 lines that score answers by substring-matching ~30 hardcoded keywords (`"api"`, `"because"`, `"implemented"`). Candidate sees a numeric score with no indication it came from keyword counting. Violates master prompt rule 4 and PART 14 ("never silently present mock results as real AI evaluations"). |
| **D2** | 🔴 Critical | **Orphan resume rows.** `app/api/resume/route.ts` creates the `Resume` row *before* `parseResume()`, with no transaction. Parse failure leaves a resume with no profile — the exact 3/0 state in the DB. |
| **D3** | 🔴 High | **Auth bypass.** `/resume.html` and `/role_selection.html` are static files in `public/`, unreachable by the middleware matcher. Load without a session. |
| **D4** | 🔴 High | **Browser-side TSX transpilation.** `landing.html`, `resume.html`, `role_selection.html` load React 18, ReactDOM, **@babel/standalone**, and Tailwind from unpkg/CDN, then compile TSX in the browser at runtime — inside a Next.js app that already bundles React and Tailwind. Unshippable. |
| **D5** | 🟠 Medium | **Hybrid UI.** 3 screens static HTML, 4 screens React. Two incompatible rendering models, no shared components. |
| **D6** | 🟠 Medium | **13 TypeScript errors**, incl. `recommendedAction: string` not assignable to `RecommendedAction` — the local fallback returns an unvalidated action the state machine then switches on. |
| **D7** | 🟠 Medium | **No AI output validation.** `completeStructured<T>()` casts to `T` with no runtime schema check. Zod is a dependency but unused for AI responses. Master prompt PART 8 requires it. |
| **D8** | 🟠 Medium | **No timeouts / no retry-with-backoff** on any AI call. A hung Gemini request hangs the interview. |
| **D9** | 🟡 Low | No indexes on `Interview.userId`, `InterviewQuestion.interviewId`, `Resume.userId`. |
| **D10** | 🟡 Low | No prompt-injection defence. Resume text is interpolated directly into system/user prompts. |

---

## 5. Roadmap

Ordered by dependency. ✅ done · 🔵 in progress · ⬜ not started · 🚫 blocked

### Phase 1 — Audit ✅
- [x] Compare archive vs nested backup
- [x] Establish runtime baseline
- [x] Feature inventory + defect register
- [x] `IMPLEMENTATION_STATUS.md`

### Phase 2 — Foundation repair ✅ (code complete, runtime verification blocked by B1)
- [x] **Typecheck clean: 13 errors → 0** (`npx tsc --noEmit`)
- [x] **D1 silent fallback removed.** `analyzeAnswer` now returns `{analysis, source, degradedReason}`; nothing is scored without saying who scored it. Provenance persisted on both the answer and the report.
- [x] **175 lines of duplicate heuristic deleted** (`localAnswerAnalysis`) — one heuristic path now, in the analyzer.
- [x] **D2 fixed.** Resume parse happens *before* any write; `Resume` + `CandidateProfile` commit in one `$transaction`. No more orphan resumes.
- [x] **D7 fixed.** Every AI structured response validated with Zod (`lib/ai/schemas.ts`) before use; one re-prompt with the specific validation errors, then a typed failure.
- [x] **D8 fixed.** Provider has per-request timeouts (`AI_TIMEOUT_MS`, default 45s) and bounded exponential backoff with jitter, retrying transient failures only.
- [x] **D10 addressed.** Resume text, questions and answers are fenced and labelled as data in the analysis prompt, with an instruction to treat embedded commands as content to be graded.
- [x] **D11 fixed (newly discovered).** The AI report and the local report wrote *incompatible JSON shapes* to the same column — different keys, different nesting, and a 0-10 vs 0-100 scale clash. The feedback page reads the rich shape, so **any degraded report would have crashed it** on `whatWasGood.length`. Both paths now emit canonical `InterviewFeedbackData`.
- [x] **D12 fixed (newly discovered).** `answerAnalyzer.ts` bypassed the provider abstraction entirely — it built its own OpenAI client pointed at Gemini, so `AI_PROVIDER=openai|anthropic` silently had no effect on the single most important call in the product, and it carried duplicated retry logic. Now routed through `provider.ts`.
- [x] **Scoring unified to 0-100** across analysis and reports (was 0-10 in the analyzer, 0-100 in the report generator, mixed in the same fields).
- [x] **Explicit scoring rubric** added to the analysis prompt with banded anchors, plus a requirement that every score be backed by evidence in `strengths`/`missingPoints`/`technicalIssues`.
- [x] **Per-mode rubrics** (`lib/interviewModes.ts`): 5 modes with distinct criterion weights; the server recomputes the aggregate score from criterion scores rather than trusting the model's own overall figure.
- [x] **8 role presets** with real competency sets, not just labels.
- [x] Schema: provenance columns (`source`, `degradedReason`), `difficulty`, `targetQuestionCount`, and 6 missing indexes. **Migration pending B1.**
- [x] **21 new unit tests written and passing** (`tests/aiLayer.test.ts`) — the first tests that have ever executed in this repo.

### Phase 3 — Design system ✅
- [x] **Token system** (`app/globals.css`): brand + ink ramps, semantic surface/line/content/accent/status tokens, elevation scale. Components never hardcode a hex, which is why both themes stay in step.
- [x] **Light + dark themes.** Dark is re-stepped, not inverted — ink-tinted surfaces that rise with elevation, lifted accent, near-white text to avoid halation.
- [x] **Theme persistence with no flash.** Pre-paint inline script sets the class before React hydrates. **8/8 browser tests pass**, including "dark persists on a different route" — the specific mixed-theme failure the spec called out.
- [x] **Component library** (`components/ui/`): Button (5 variants, loading-locked), Card set, Badge, Input/Textarea/Select/Label/Field, Alert, Skeleton, EmptyState, Progress, ScoreRing.
- [x] **Type scale, radii, shadows, one easing** — replacing the ad-hoc `text-[13px]` values scattered through the old markup.
- [x] **Accessibility**: skip link, `:focus-visible` rings (verified computed as 2px accent), `prefers-reduced-motion` honoured, ARIA on every control, roles on progress/radio/accordion.
- [x] **Chart palette validated, not eyeballed.** Ran the dataviz validator: the original status trio **failed** two checks — `danger` sat ΔE 9.1 from the brand accent (hard fail, floor 15) and warning↔danger was ΔE 3.8 for deuteranopes. Re-stepped to `#17855f/#9a7000/#c22a4a` (light) and `#27a071/#bf8c2a/#e05a78` (dark); both pass all six checks. The brand accent is now barred from chart marks.

### Phase 4 — UI consolidation ✅
- [x] **D4 fixed.** Deleted `landing.html`, `resume.html`, `role_selection.html` — 2,183 lines that loaded React, ReactDOM, **@babel/standalone** and Tailwind from unpkg/CDN and transpiled TSX in the browser at runtime, inside a Next.js app that already bundles all of it.
- [x] **D3 auth bypass closed.** Verified: `/resume.html` and `/role_selection.html` now return **404**; `/home`, `/resume`, `/history`, `/interview/new` return **307 → /login?next=…**. Middleware also fails closed when `JWT_SECRET` is unset.
- [x] **D5 fixed.** All screens are React. No hybrid rendering model.
- [x] **Landing page** — all 13 required sections, with an interactive replay of an adaptive exchange. Modes section renders from the real `MODE_DEFINITIONS`, not hand-copied text.
- [x] **Auth pages** — signup + login, inline validation mirroring the server rule, password strength meter, show/hide, double-submit guard.
- [x] **Resume page** — drag-and-drop, client validation, and the **review-and-correct editor the spec required** (`PUT /api/profile`), which did not exist before: a mis-parsed skill silently shaped every future interview.
- [x] **Interview setup** — 5 modes, 8 role presets with real competency sets, difficulty, duration, question count, optional job description, and a live display of how the chosen mode weights each criterion.
- [x] **Dashboard rebuilt** — every figure computed from the user's own rows (`lib/analytics.ts`); empty states instead of fabricated numbers; trend chart with crosshair tooltip and a table view.
- [x] **History page** — search, filter by mode/status, and permanent delete behind a confirmation, with children removed in dependency order inside a transaction.
- [x] **Rate limiting** — auth (10/10min per IP), resume upload, interview creation. Documented honestly as per-instance.
- [x] **Interview screen and report screen restyled** onto the design system. Both previously used `text-ink`, `bg-white`, `border-slate-*` and hardcoded hex, so they rendered light-on-light in dark mode; the report also used a `.card` class that no longer existed, which I removed in Phase 3 — a regression I introduced and have now fixed.
- [x] **Per-answer provenance surfaced live.** All three `processAnswer` return paths now carry `analysisSource`, and the interview screen warns the moment an answer is scored by the heuristic rather than letting the candidate finish believing a model was listening. The report shows the same banner.
- [x] **Logout hardened** — POST-only with a 303 redirect, so it cannot be triggered by an `<img>` tag.

### Phase 5-8 — Product 🚫 (needs B1 for verification)
- [ ] Interview modes + rubrics · onboarding · dashboard · history · progress tracking

### Phase 9-12 — Advanced / testing 🚫
- [ ] Voice · coding · JD matching · full E2E

---

## 6. Scope note

The master prompt specifies a product that includes voice interviews, a sandboxed code-execution environment, company-specific tracks, an AI tutor, a notification centre, and email verification. That is a multi-month build for a team.

I will not claim those are done when they are not. Priority order is: **make the existing core correct and verifiable first**, then extend. Anything not built will stay listed in section 3C.


---

## 7. Verification on a normal machine (2026-12-19)

`npm install`, `prisma generate`, `tsc --noEmit` (0 errors), `next build` (success) and `vitest run` (**30/30**) all pass. Two engine tests were previously failing because of test bugs, not engine bugs: test 2's "strong" answer was only ~35 words with no reasoning (the heuristic rightly followed up), and test 5 counted follow-ups across the whole interview instead of per competency. Both tests fixed. README no longer claims voice features that do not exist.

## 8. Rename and fixes (2026-12-20)

- Renamed the product to **InterviewIQPlus** (UI, metadata, cookie `interviewiqplus_session`, theme key, package name).
- Signup/login "Something went wrong": the local `.env` still pointed `DATABASE_URL` at SQLite while the schema is now PostgreSQL. API errors now report database/config problems clearly; emails are trimmed and lower-cased server-side.
- Technical/HR/Mixed interviews no longer require a resume at the API (the UI already allowed it); the setup screen defaults to Technical when there is no resume.
- The chosen question count is now honoured (it was saved but ignored).
- The local/mock report clamped all scores to 10 instead of 100 (every report read 10/100); fixed.
- Unknown interview ids return 404; wrong-state answers return 409 instead of a generic 500.
- A valid cookie for a deleted account is no longer treated as signed in.
- Engine tests now use `TEST_DATABASE_URL` (PostgreSQL); verified 30/30 against a real Postgres.
