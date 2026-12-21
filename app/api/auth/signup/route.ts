import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { hashPassword, createSession, setSessionCookie } from "@/lib/auth";
import { handleApiError, tooManyRequests } from "@/lib/apiError";
import { rateLimit, clientKey, LIMITS } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const schema = z.object({
  email: z.string().trim().email().transform((s) => s.toLowerCase()),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export async function POST(req: NextRequest) {
  try {
    // Brute-force guard. Keyed by IP because the caller is not authenticated
    // yet; see lib/rateLimit.ts on why this is a speed bump, not a boundary.
    const rl = rateLimit(clientKey(req, "signup"), LIMITS.auth.limit, LIMITS.auth.windowMs);
    if (!rl.ok) return tooManyRequests(rl);

    const body = schema.parse(await req.json());

    const existing = await prisma.user.findUnique({ where: { email: body.email } });
    if (existing) {
      return NextResponse.json({ error: "An account with this email already exists" }, { status: 409 });
    }

    const passwordHash = await hashPassword(body.password);
    const user = await prisma.user.create({ data: { email: body.email, passwordHash } });

    const token = await createSession(user.id);
    await setSessionCookie(token);

    return NextResponse.json({ user: { id: user.id, email: user.email } }, { status: 201 });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: err.errors[0]?.message || "Invalid input" }, { status: 400 });
    }
    return handleApiError(err);
  }
}
