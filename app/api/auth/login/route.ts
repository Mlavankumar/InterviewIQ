import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { verifyPassword, createSession, setSessionCookie } from "@/lib/auth";
import { handleApiError, tooManyRequests } from "@/lib/apiError";
import { rateLimit, clientKey, LIMITS } from "@/lib/rateLimit";

export const dynamic = "force-dynamic";

const schema = z.object({ email: z.string().trim().email().transform((s) => s.toLowerCase()), password: z.string() });

export async function POST(req: NextRequest) {
  try {
    // Brute-force guard. Keyed by IP because the caller is not authenticated
    // yet; see lib/rateLimit.ts on why this is a speed bump, not a boundary.
    const rl = rateLimit(clientKey(req, "login"), LIMITS.auth.limit, LIMITS.auth.windowMs);
    if (!rl.ok) return tooManyRequests(rl);

    const body = schema.parse(await req.json());

    const user = await prisma.user.findUnique({ where: { email: body.email } });
    if (!user || !(await verifyPassword(body.password, user.passwordHash))) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const token = await createSession(user.id);
    await setSessionCookie(token);

    return NextResponse.json({ user: { id: user.id, email: user.email } });
  } catch (err) {
    if (err instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid input" }, { status: 400 });
    }
    return handleApiError(err);
  }
}
