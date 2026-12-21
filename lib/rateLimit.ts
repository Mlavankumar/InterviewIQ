/**
 * Fixed-window rate limiting.
 *
 * Scope and honesty about it
 * --------------------------
 * This store is **in-process**. On a single instance it is a real control; run
 * two instances behind a load balancer and each keeps its own counters, so the
 * effective limit multiplies by the instance count. It is therefore a
 * brute-force speed bump and a cost guard, not a security boundary.
 *
 * `DEPLOYMENT.md` records this as a known limitation with the exact change
 * needed for a shared store: implement `RateLimitStore` against Redis and pass
 * it to `rateLimit()`. Nothing else has to change.
 */

export interface RateLimitResult {
  ok: boolean;
  limit: number;
  remaining: number;
  /** Unix ms when the current window ends. */
  resetAt: number;
  /** Seconds the caller should wait. Only meaningful when `ok` is false. */
  retryAfter: number;
}

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();

// Bound the map so a flood of distinct keys cannot grow it without limit.
const MAX_KEYS = 10_000;

function sweep(now: number) {
  if (buckets.size < MAX_KEYS) return;
  for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  // Still oversized after clearing expired entries: drop the oldest windows.
  if (buckets.size >= MAX_KEYS) {
    const sorted = [...buckets.entries()].sort((a, b) => a[1].resetAt - b[1].resetAt);
    for (let i = 0; i < Math.ceil(sorted.length * 0.2); i++) buckets.delete(sorted[i][0]);
  }
}

export function rateLimit(key: string, limit: number, windowMs: number): RateLimitResult {
  const now = Date.now();
  sweep(now);

  let b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    b = { count: 0, resetAt: now + windowMs };
    buckets.set(key, b);
  }

  b.count++;
  const remaining = Math.max(0, limit - b.count);
  const ok = b.count <= limit;

  return {
    ok,
    limit,
    remaining,
    resetAt: b.resetAt,
    retryAfter: ok ? 0 : Math.max(1, Math.ceil((b.resetAt - now) / 1000)),
  };
}

/**
 * Best-effort client identifier.
 *
 * `x-forwarded-for` is attacker-controlled unless a trusted proxy sets it, so
 * this is only safe behind one. Prefer a user id when the caller is
 * authenticated — that is what the AI-cost limiters below use.
 */
export function clientKey(req: Request, prefix: string): string {
  const xff = req.headers.get("x-forwarded-for");
  const ip = xff ? xff.split(",")[0].trim() : req.headers.get("x-real-ip") || "unknown";
  return `${prefix}:${ip}`;
}

/** Headers every rate-limited response carries, success or failure. */
export function rateLimitHeaders(r: RateLimitResult): Record<string, string> {
  const h: Record<string, string> = {
    "RateLimit-Limit": String(r.limit),
    "RateLimit-Remaining": String(r.remaining),
    "RateLimit-Reset": String(Math.ceil((r.resetAt - Date.now()) / 1000)),
  };
  if (!r.ok) h["Retry-After"] = String(r.retryAfter);
  return h;
}

/** Tuned per route: auth is about brute force, AI routes are about cost. */
export const LIMITS = {
  /** Login/signup attempts per IP. */
  auth: { limit: 10, windowMs: 10 * 60_000 },
  /** Resume uploads per user — each one is a parse call. */
  resumeUpload: { limit: 10, windowMs: 60 * 60_000 },
  /** Interview creations per user — each builds a plan. */
  interviewCreate: { limit: 20, windowMs: 60 * 60_000 },
  /** Answer submissions per user — the hottest AI path. */
  answer: { limit: 120, windowMs: 60 * 60_000 },
} as const;
