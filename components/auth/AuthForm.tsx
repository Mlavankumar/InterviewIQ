"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input, Alert } from "@/components/ui";
import { cn } from "@/lib/cn";

type Mode = "signup" | "login";

/** Mirrors the server rule in app/api/auth/signup/route.ts (min 8).
 *  Validation is duplicated here only to give immediate feedback — the server
 *  remains the authority and is never trusted to have been pre-checked. */
const MIN_PASSWORD = 8;

function passwordStrength(pw: string): { score: 0 | 1 | 2 | 3; label: string } {
  if (pw.length < MIN_PASSWORD) return { score: 0, label: "Too short" };
  let n = 0;
  if (pw.length >= 12) n++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) n++;
  if (/\d/.test(pw)) n++;
  if (/[^A-Za-z0-9]/.test(pw)) n++;
  if (n <= 1) return { score: 1, label: "Weak" };
  if (n <= 2) return { score: 2, label: "Reasonable" };
  return { score: 3, label: "Strong" };
}

export function AuthForm({ mode }: { mode: Mode }) {
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [show, setShow] = React.useState(false);
  const [touched, setTouched] = React.useState<{ email?: boolean; password?: boolean }>({});
  const [formError, setFormError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const emailError =
    touched.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
      ? "Enter a valid email address"
      : null;

  const passwordError =
    touched.password && mode === "signup" && password.length > 0 && password.length < MIN_PASSWORD
      ? `Password must be at least ${MIN_PASSWORD} characters`
      : null;

  const strength = mode === "signup" && password ? passwordStrength(password) : null;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ email: true, password: true });
    setFormError(null);

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return;
    if (mode === "signup" && password.length < MIN_PASSWORD) return;
    if (!password) return;

    // Guard against a double submit creating two accounts.
    if (submitting) return;
    setSubmitting(true);

    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), password }),
      });
      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        setFormError(
          data.error ||
            (res.status === 429
              ? "Too many attempts. Please wait a moment and try again."
              : "Something went wrong. Please try again."),
        );
        setSubmitting(false);
        return;
      }

      // Server Components must re-read the new session cookie.
      router.replace("/home");
      router.refresh();
    } catch {
      setFormError("Could not reach the server. Check your connection and try again.");
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      {formError && <Alert tone="danger">{formError}</Alert>}

      <Field label="Email" htmlFor="email" required error={emailError}>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          autoFocus
          placeholder="you@example.com"
          value={email}
          invalid={!!emailError}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={() => setTouched((t) => ({ ...t, email: true }))}
        />
      </Field>

      <Field
        label="Password"
        htmlFor="password"
        required
        error={passwordError}
        help={mode === "signup" && !passwordError ? `At least ${MIN_PASSWORD} characters` : undefined}
      >
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={show ? "text" : "password"}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            placeholder={mode === "signup" ? "Create a password" : "Your password"}
            value={password}
            invalid={!!passwordError}
            className="pr-11"
            onChange={(e) => setPassword(e.target.value)}
            onBlur={() => setTouched((t) => ({ ...t, password: true }))}
          />
          <button
            type="button"
            onClick={() => setShow((v) => !v)}
            aria-label={show ? "Hide password" : "Show password"}
            className="absolute right-1 top-1 inline-flex size-8 items-center justify-center rounded-md text-content-tertiary hover:bg-surface-hover hover:text-content-secondary"
          >
            <svg viewBox="0 0 20 20" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
              {show
                ? <><path d="M3 3l14 14" /><path d="M8.2 8.3a2.5 2.5 0 003.5 3.5" /><path d="M6.1 6.2C4.3 7.3 2.9 9 2 10c1.6 2.6 4.4 5 8 5 1.3 0 2.5-.3 3.6-.9M16.5 12.8C17.3 12 18 11 18.5 10 16.9 7.4 14.1 5 10.5 5c-.5 0-1 0-1.4.1" /></>
                : <><path d="M2 10s3-5 8-5 8 5 8 5-3 5-8 5-8-5-8-5z" /><circle cx="10" cy="10" r="2.4" /></>}
            </svg>
          </button>
        </div>
      </Field>

      {strength && (
        <div aria-live="polite">
          <div className="flex gap-1.5">
            {[1, 2, 3].map((i) => (
              <span
                key={i}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors duration-200",
                  strength.score >= i
                    ? strength.score === 1 ? "bg-danger" : strength.score === 2 ? "bg-warning" : "bg-success"
                    : "bg-surface-hover",
                )}
              />
            ))}
          </div>
          <p className="mt-1.5 text-sm text-content-tertiary">{strength.label}</p>
        </div>
      )}

      <Button type="submit" size="lg" className="w-full" loading={submitting}>
        {mode === "signup" ? "Create account" : "Sign in"}
      </Button>
    </form>
  );
}
