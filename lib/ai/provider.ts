/**
 * Central server-side LLM access point.
 *
 * All AI services call this module so API keys never leave the server.
 *
 * What changed from the original implementation
 * ---------------------------------------------
 * 1. **Timeouts.** Every request is bounded by `AI_TIMEOUT_MS` (default 45s).
 *    Previously a hung provider request hung the interview indefinitely.
 * 2. **Retry with exponential backoff + jitter** on transient failures only
 *    (429, 5xx, network). Non-transient failures (401, 400) fail immediately —
 *    retrying a bad API key just wastes 3x the latency.
 * 3. **Error normalization.** Provider-specific errors become `AIError` with a
 *    stable `kind`, so callers can branch without knowing which SDK threw.
 *    Master prompt PART 14: "Error normalization."
 * 4. **Schema validation.** `completeStructured` now takes a Zod schema and
 *    validates before returning. Master prompt PART 8 / PART 13.
 * 5. **Usage tracking.** Token counts are recorded per call where the provider
 *    reports them. Master prompt PART 14: "Usage tracking."
 * 6. **No silent mock.** Mock mode is explicit and every result carries
 *    `source: "mock"` so the UI can label it. Master prompt PART 14:
 *    "never silently present mock results as real AI evaluations."
 */
import Anthropic from "@anthropic-ai/sdk";
import OpenAI from "openai";
import type { ZodType, ZodTypeDef } from "zod";

export type Provider = "gemini" | "anthropic" | "openai" | "mock";

/** Where a piece of AI-derived data actually came from. Persisted and shown. */
export type AnalysisSource = "ai" | "mock" | "heuristic";

export type AIErrorKind =
  | "NOT_CONFIGURED"   // no API key
  | "AUTH"             // key rejected
  | "RATE_LIMIT"       // 429 / quota
  | "TIMEOUT"
  | "UNAVAILABLE"      // 5xx
  | "MODEL_NOT_FOUND"  // 404: the configured model name does not exist
  | "INVALID_RESPONSE" // unparseable or schema-invalid
  | "UNKNOWN";

export class AIError extends Error {
  constructor(
    readonly kind: AIErrorKind,
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
    this.name = "AIError";
  }

  /** Transient failures are worth retrying; the rest are not. */
  get transient(): boolean {
    return (
      this.kind === "RATE_LIMIT" ||
      this.kind === "TIMEOUT" ||
      this.kind === "UNAVAILABLE"
    );
  }

  /** Safe to show a candidate mid-interview. Never leaks provider internals. */
  get userMessage(): string {
    switch (this.kind) {
      case "NOT_CONFIGURED":
        return "The AI interviewer is not configured on this server.";
      case "AUTH":
        return "The AI provider rejected this server's credentials.";
      case "RATE_LIMIT":
        return "The AI provider is rate-limiting requests. Please retry shortly.";
      case "TIMEOUT":
        return "The AI interviewer took too long to respond.";
      case "UNAVAILABLE":
        return "The AI provider is temporarily unavailable.";
      case "MODEL_NOT_FOUND":
        return "The AI model configured on this server does not exist. Check GEMINI_MODEL / AI_MODEL in .env.local.";
      case "INVALID_RESPONSE":
        return "The AI interviewer returned a response this server could not read.";
      default:
        return "The AI interviewer is unavailable right now.";
    }
  }
}

function getProvider(): Provider {
  const p = (process.env.AI_PROVIDER || "gemini").toLowerCase();
  if (p === "gemini" || p === "anthropic" || p === "openai" || p === "mock") return p;
  return "gemini";
}

export function activeProvider(): Provider {
  return getProvider();
}

/** True when the configured provider can actually make a live call. */
export function isProviderConfigured(): boolean {
  const p = getProvider();
  if (p === "mock") return true;
  const key =
    p === "gemini"
      ? process.env.GEMINI_API_KEY
      : p === "openai"
        ? process.env.OPENAI_API_KEY
        : process.env.ANTHROPIC_API_KEY;
  // Reject the placeholder values shipped in .env.example.
  if (!key) return false;
  const trimmed = key.trim();
  if (!trimmed) return false;
  if (/^(paste|your|replace|changeme|xxx)/i.test(trimmed)) return false;
  return trimmed.length >= 20;
}

let geminiClient: OpenAI | null = null;
let anthropicClient: Anthropic | null = null;
let openaiClient: OpenAI | null = null;

function timeoutMs(): number {
  const raw = Number(process.env.AI_TIMEOUT_MS);
  return Number.isFinite(raw) && raw > 0 ? raw : 45_000;
}

function maxRetries(): number {
  const raw = Number(process.env.AI_MAX_RETRIES);
  return Number.isFinite(raw) && raw >= 0 ? Math.min(raw, 5) : 2;
}

function requireKey(name: string): string {
  const v = process.env[name];
  if (!v || !v.trim() || /^(paste|your|replace|changeme)/i.test(v.trim())) {
    throw new AIError(
      "NOT_CONFIGURED",
      `${name} is not set. Add a real key to .env.local.`,
    );
  }
  return v.trim();
}

function getGemini() {
  if (!geminiClient) {
    geminiClient = new OpenAI({
      apiKey: requireKey("GEMINI_API_KEY"),
      baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
      timeout: timeoutMs(),
      maxRetries: 0, // retries handled here, with our own backoff policy
    });
  }
  return geminiClient;
}

function getAnthropic() {
  if (!anthropicClient) {
    anthropicClient = new Anthropic({
      apiKey: requireKey("ANTHROPIC_API_KEY"),
      timeout: timeoutMs(),
      maxRetries: 0,
    });
  }
  return anthropicClient;
}

function getOpenAI() {
  if (!openaiClient) {
    openaiClient = new OpenAI({
      apiKey: requireKey("OPENAI_API_KEY"),
      timeout: timeoutMs(),
      maxRetries: 0,
    });
  }
  return openaiClient;
}

/** Map any thrown provider error onto a stable `AIError`. */
function normalizeError(err: unknown): AIError {
  if (err instanceof AIError) return err;

  const status: number | undefined =
    typeof err === "object" && err !== null && "status" in err
      ? Number((err as { status?: unknown }).status)
      : undefined;

  const name = err instanceof Error ? err.name : "";
  const msg = err instanceof Error ? err.message : String(err);

  if (
    name === "AbortError" ||
    name === "APIUserAbortError" ||
    /request was aborted|aborted|timeout|timed out|ETIMEDOUT/i.test(msg)
  ) {
    return new AIError("TIMEOUT", "AI request timed out", err);
  }
  if (status === 401 || status === 403) {
    return new AIError("AUTH", "AI provider rejected credentials", err);
  }
  // Gemini's OpenAI-compatible endpoint answers an unknown model with a bare
  // 404 and no body, so there is nothing in the message to pattern-match on.
  // Without this case it fell through to UNKNOWN and the operator was told
  // "unavailable right now" for what is really a one-word config error.
  if (status === 404) {
    return new AIError(
      "MODEL_NOT_FOUND",
      `Model not found (404). The configured model name is wrong or unavailable to this API key.`,
      err,
    );
  }
  if (status === 429 || /rate.?limit|quota|RESOURCE_EXHAUSTED/i.test(msg)) {
    return new AIError("RATE_LIMIT", "AI provider rate limit reached", err);
  }
  if ((status && status >= 500) || /unavailable|overloaded|ECONNRESET|ENOTFOUND|fetch failed/i.test(msg)) {
    return new AIError("UNAVAILABLE", "AI provider unavailable", err);
  }
  return new AIError("UNKNOWN", msg || "Unknown AI error", err);
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ===== Usage tracking =====

export interface UsageRecord {
  provider: Provider;
  model: string;
  promptTokens: number;
  completionTokens: number;
  at: number;
}

const usageLog: UsageRecord[] = [];
const USAGE_LOG_CAP = 500;

function recordUsage(r: UsageRecord) {
  usageLog.push(r);
  if (usageLog.length > USAGE_LOG_CAP) usageLog.splice(0, usageLog.length - USAGE_LOG_CAP);
}

/** In-process usage snapshot. Not durable across restarts by design — the
 *  per-user durable record lives in the database (`AiUsage`). */
export function usageSnapshot(): { calls: number; promptTokens: number; completionTokens: number } {
  return usageLog.reduce(
    (acc, u) => ({
      calls: acc.calls + 1,
      promptTokens: acc.promptTokens + u.promptTokens,
      completionTokens: acc.completionTokens + u.completionTokens,
    }),
    { calls: 0, promptTokens: 0, completionTokens: 0 },
  );
}

export interface CompleteOptions {
  system: string;
  user: string;
  maxTokens?: number;
  /** Only used when AI_PROVIDER=mock. Absence in mock mode is an error. */
  mockResponse?: () => string;
  /** Lower is more deterministic. Evaluation calls should pass a low value. */
  temperature?: number;
  /** Override AI_TIMEOUT_MS for this call. Use for unusually large prompts. */
  timeoutMs?: number;
  /** Request a JSON-only response where the provider supports it. */
  json?: boolean;
  signal?: AbortSignal;
}

export interface CompleteResult {
  text: string;
  source: AnalysisSource;
  provider: Provider;
  model: string;
}

async function withTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  outer?: AbortSignal,
  overrideMs?: number,
): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), overrideMs ?? timeoutMs());
  const onOuterAbort = () => ctrl.abort();
  outer?.addEventListener("abort", onOuterAbort);
  try {
    return await fn(ctrl.signal);
  } finally {
    clearTimeout(timer);
    outer?.removeEventListener("abort", onOuterAbort);
  }
}

async function callOnce(opts: CompleteOptions): Promise<CompleteResult> {
  const provider = getProvider();

  if (provider === "mock") {
    if (!opts.mockResponse) {
      throw new AIError(
        "NOT_CONFIGURED",
        "AI_PROVIDER=mock but this call site provides no mockResponse",
      );
    }
    return { text: opts.mockResponse(), source: "mock", provider, model: "mock" };
  }

  if (provider === "anthropic") {
    const model = process.env.AI_MODEL || "claude-3-5-sonnet-latest";
    const res = await withTimeout(
      (signal) =>
        getAnthropic().messages.create(
          {
            model,
            max_tokens: opts.maxTokens ?? 1024,
            system: opts.system,
            temperature: opts.temperature,
            messages: [{ role: "user", content: opts.user }],
          },
          { signal },
        ),
      opts.signal,
      opts.timeoutMs,
    );
    recordUsage({
      provider,
      model,
      promptTokens: res.usage?.input_tokens ?? 0,
      completionTokens: res.usage?.output_tokens ?? 0,
      at: Date.now(),
    });
    const block = res.content.find((b) => b.type === "text");
    return {
      text: block && block.type === "text" ? block.text : "",
      source: "ai",
      provider,
      model,
    };
  }

  const isOpenAI = provider === "openai";
  const client = isOpenAI ? getOpenAI() : getGemini();
  const model = isOpenAI
    ? process.env.AI_MODEL || "gpt-4o-mini"
    // Keep this in step with https://ai.google.dev/gemini-api/docs/openai —
    // Google retires model names, and a retired one answers with a bare 404
    // and no body, which is near-impossible to diagnose from the app alone.
    // Run `node scripts/check-ai.mjs` to list what a given key can actually use.
    : process.env.GEMINI_MODEL || process.env.AI_MODEL || "gemini-3.8-flash";

  const res = await withTimeout(
    (signal) =>
      client.chat.completions.create(
        {
          model,
          max_tokens: opts.maxTokens ?? 1024,
          temperature: opts.temperature,
          ...(opts.json ? { response_format: { type: "json_object" as const } } : {}),
          messages: [
            { role: "system", content: opts.system },
            { role: "user", content: opts.user },
          ],
        },
        { signal },
      ),
    opts.signal,
    opts.timeoutMs,
  );

  recordUsage({
    provider,
    model,
    promptTokens: res.usage?.prompt_tokens ?? 0,
    completionTokens: res.usage?.completion_tokens ?? 0,
    at: Date.now(),
  });

  return { text: res.choices[0]?.message?.content || "", source: "ai", provider, model };
}

/**
 * One completion, with timeout and bounded retry on transient failures.
 * Throws `AIError` — callers must handle it, not swallow it.
 */
export async function completeDetailed(opts: CompleteOptions): Promise<CompleteResult> {
  const attempts = maxRetries() + 1;
  let lastError: AIError | undefined;

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      return await callOnce(opts);
    } catch (err) {
      const e = normalizeError(err);
      lastError = e;
      if (!e.transient || attempt === attempts - 1) throw e;
      // Exponential backoff with full jitter: 0.5s, 1s, 2s (±).
      const base = 500 * 2 ** attempt;
      await sleep(base / 2 + Math.random() * base);
    }
  }

  throw lastError ?? new AIError("UNKNOWN", "AI call failed");
}

/** Back-compatible string-returning wrapper. */
export async function complete(opts: CompleteOptions): Promise<string> {
  return (await completeDetailed(opts)).text;
}

/** Extract the first JSON value from a model response. */
export function parseJson<T>(raw: string): T {
  let text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1].trim();
  const start = text.search(/[{[]/);
  if (start === -1) throw new AIError("INVALID_RESPONSE", "No JSON found in model response");
  text = text.slice(start);

  // Trim trailing prose after the JSON value by scanning for the matching close.
  const open = text[0];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === open) depth++;
    else if (ch === close) {
      depth--;
      if (depth === 0) {
        text = text.slice(0, i + 1);
        break;
      }
    }
  }

  try {
    return JSON.parse(text) as T;
  } catch (err) {
    // Truncation (hit max_tokens mid-object) and prose-wrapped output both
    // land here and look identical without seeing the payload.
    const head = raw.slice(0, 200).replace(/\s+/g, " ");
    const tail = raw.length > 200 ? raw.slice(-120).replace(/\s+/g, " ") : "";
    const looksTruncated = depth > 0;
    console.error(
      `[provider] Unparseable response (${raw.length} chars${looksTruncated ? ", UNCLOSED — likely truncated by max_tokens" : ""}).` +
        `\n  starts: ${head}${tail ? `\n  ends:   …${tail}` : ""}`,
    );
    throw new AIError(
      "INVALID_RESPONSE",
      looksTruncated
        ? "Model response was cut off before the JSON finished (raise maxTokens)"
        : "Model response was not valid JSON",
      err,
    );
  }
}

export interface StructuredResult<T> {
  data: T;
  source: AnalysisSource;
  provider: Provider;
  model: string;
}

/**
 * A completion whose response must satisfy `schema`.
 *
 * On a parse or validation failure the model is re-prompted **once** with the
 * specific validation errors, which recovers most malformed responses. A second
 * failure throws `AIError("INVALID_RESPONSE")` rather than returning a
 * half-valid object.
 */
export async function completeStructuredDetailed<T>(
  opts: CompleteOptions & { schema: ZodType<T, ZodTypeDef, unknown> },
): Promise<StructuredResult<T>> {
  const { schema, ...rest } = opts;

  const attempt = async (userText: string): Promise<StructuredResult<T>> => {
    const res = await completeDetailed({ ...rest, json: true, user: userText });
    const parsed = schema.safeParse(parseJson<unknown>(res.text));
    if (!parsed.success) {
      const issues = parsed.error.issues
        .slice(0, 8)
        .map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("; ");
      throw new AIError("INVALID_RESPONSE", `Response failed validation — ${issues}`);
    }
    return { data: parsed.data, source: res.source, provider: res.provider, model: res.model };
  };

  try {
    return await attempt(rest.user);
  } catch (err) {
    const e = normalizeError(err);
    // Only a shape problem is worth re-prompting. Auth/rate-limit will not improve.
    if (e.kind !== "INVALID_RESPONSE") throw e;

    return attempt(
      `${rest.user}

IMPORTANT: Your previous response was rejected by the server's validator.
Reason: ${e.message}
Respond with ONLY valid JSON matching the required shape exactly. No markdown fences, no commentary.`,
    );
  }
}

/** Back-compatible wrapper returning just the validated data. */
export async function completeStructured<T>(
  opts: CompleteOptions & { schema: ZodType<T, ZodTypeDef, unknown> },
): Promise<T> {
  return (await completeStructuredDetailed(opts)).data;
}
