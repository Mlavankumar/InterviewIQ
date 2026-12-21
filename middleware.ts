import { NextRequest, NextResponse } from "next/server";
import { jwtVerify } from "jose";

/**
 * Route protection.
 *
 * The previous matcher listed "/resume/:path*" and "/role-selection/:path*",
 * but those pages were not React routes at all — they were static files in
 * public/ served at /resume.html and /role_selection.html, which the matcher
 * never matched. Both screens loaded with no session. Those files are gone and
 * the pages are now real routes, so the matcher actually covers them.
 *
 * This is a redirect for UX, not the security boundary. Every API route
 * independently calls requireUserId(); middleware alone must never be the only
 * thing standing between a request and another user's data.
 */
const COOKIE_NAME = "interviewiqplus_session";

const PROTECTED_PREFIXES = ["/home", "/interview", "/resume", "/history", "/settings"];

async function isAuthenticated(req: NextRequest): Promise<boolean> {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return false;

  const secret = process.env.JWT_SECRET;
  // An unset secret must fail closed. Verifying against an empty key would
  // reject every token anyway, but being explicit avoids a silent misconfig.
  if (!secret) {
    console.error("[middleware] JWT_SECRET is not set — refusing all protected routes");
    return false;
  }

  try {
    await jwtVerify(token, new TextEncoder().encode(secret));
    return true;
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;

  if (!PROTECTED_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"))) {
    return NextResponse.next();
  }

  if (await isAuthenticated(req)) return NextResponse.next();

  // Send them to sign-in, and back where they were headed afterwards.
  const url = new URL("/login", req.url);
  url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: [
    "/home/:path*",
    "/interview/:path*",
    "/resume/:path*",
    "/history/:path*",
    "/settings/:path*",
  ],
};
