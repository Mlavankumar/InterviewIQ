import { NextResponse } from "next/server";
import { clearSessionCookie } from "@/lib/auth";

export const dynamic = "force-dynamic";

/**
 * Logout is POST-only: a GET would let any page log the user out with an
 * <img src> or a prefetch.
 *
 * It redirects rather than returning JSON so it works as a plain <form action>
 * with JavaScript disabled, which is also what the header menu posts.
 */
export async function POST(req: Request) {
  clearSessionCookie();
  // 303 forces the follow-up request to be a GET.
  return NextResponse.redirect(new URL("/login", req.url), 303);
}
