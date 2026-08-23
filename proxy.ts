import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifySessionToken, SESSION_COOKIE } from "@/lib/auth";

/**
 * Fast, in-memory check (no database call) that bounces a logged-out
 * visitor to /login before a dashboard page even starts rendering.
 *
 * This is a UX optimization, not the sole security boundary — proxy files
 * have historically had bypass edge cases (e.g. CVE-2025-29927 in
 * Next.js's middleware), so the dashboard page and its mutation routes
 * re-verify the same session token themselves before touching any data.
 * If you ever remove this file, the app stays secure; you'd just lose the
 * fast redirect and fall back to each route's own check.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const match = pathname.match(/^\/dashboard\/([^/]+)(\/login)?/);
  if (!match) return NextResponse.next();

  const [, businessSlug, isLoginPage] = match;
  if (isLoginPage) return NextResponse.next();

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  if (verifySessionToken(token, businessSlug)) {
    return NextResponse.next();
  }

  return NextResponse.redirect(new URL(`/dashboard/${businessSlug}/login`, request.url));
}

export const config = {
  matcher: ["/dashboard/:path*"],
};
