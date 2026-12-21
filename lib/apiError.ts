import { NextResponse } from "next/server";
import { AuthError } from "./auth";
import { AIError } from "./ai/provider";
import type { RateLimitResult } from "./rateLimit";
import { rateLimitHeaders } from "./rateLimit";

/** An error whose message is safe to show the user, with an HTTP status. */
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
    this.name = "HttpError";
  }
}

/**
 * Single place where an internal error becomes an HTTP response.
 *
 * Two rules:
 *  1. The client never receives a stack trace, a provider message, or anything
 *     naming an internal module. `AIError.userMessage` is deliberately scrubbed.
 *  2. The server log keeps the real error.
 */
export function handleApiError(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.message }, { status: err.status });
  }

  // findFirstOrThrow / update on a row that does not exist (or is not the
  // caller's): report 404 rather than a generic 500.
  if ((err as { code?: string } | null)?.code === "P2025") {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  if (err instanceof AuthError) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  if (err instanceof AIError) {
    const status =
      err.kind === "RATE_LIMIT" ? 429
      : err.kind === "TIMEOUT" ? 504
      : err.kind === "UNAVAILABLE" ? 503
      : err.kind === "NOT_CONFIGURED" || err.kind === "AUTH" || err.kind === "MODEL_NOT_FOUND" ? 503
      : 502;

    console.error(`[api] AIError ${err.kind}:`, err.message);
    return NextResponse.json(
      { error: err.userMessage, code: err.kind },
      { status },
    );
  }

  // Infrastructure problems (database unreachable / not migrated, missing
  // JWT_SECRET) are the most common first-run failure. Say what is wrong
  // instead of a bare 500; the detail still goes only to the server log.
  const name = (err as { name?: string } | null)?.name ?? "";
  const code = (err as { code?: string } | null)?.code ?? "";
  const msg = err instanceof Error ? err.message : "";
  if (msg.includes("JWT_SECRET")) {
    console.error("[api] Configuration error:", msg);
    return NextResponse.json(
      { error: "Server is not configured: JWT_SECRET is missing.", code: "NOT_CONFIGURED" },
      { status: 503 },
    );
  }
  if (name === "PrismaClientInitializationError" || code === "P1001" || code === "P1000" || code === "P1012") {
    console.error("[api] Database unavailable:", msg);
    return NextResponse.json(
      { error: "Cannot reach the database. Check DATABASE_URL and that the database is running.", code: "DB_UNAVAILABLE" },
      { status: 503 },
    );
  }
  if (code === "P2021" || code === "P2022") {
    console.error("[api] Database schema out of date:", msg);
    return NextResponse.json(
      { error: "The database tables are missing or out of date. Run: npx prisma db push", code: "DB_NOT_MIGRATED" },
      { status: 503 },
    );
  }

  console.error("[api] Unhandled error:", err);
  return NextResponse.json({ error: "Something went wrong" }, { status: 500 });
}

export function tooManyRequests(r: RateLimitResult) {
  return NextResponse.json(
    {
      error: `Too many requests. Try again in ${r.retryAfter} second${r.retryAfter === 1 ? "" : "s"}.`,
      code: "RATE_LIMITED",
    },
    { status: 429, headers: rateLimitHeaders(r) },
  );
}
