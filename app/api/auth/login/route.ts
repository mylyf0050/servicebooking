import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyPassword, createSessionToken, SESSION_COOKIE } from "@/lib/auth";

export async function POST(request: NextRequest) {
  const { businessSlug, password } = await request.json();

  if (!businessSlug || !password) {
    return NextResponse.json({ error: "Missing businessSlug or password." }, { status: 400 });
  }

  const business = await prisma.business.findUnique({ where: { slug: businessSlug } });

  if (!business?.passwordHash) {
    // Same generic error whether the business doesn't exist or has no
    // password set yet, so this endpoint never confirms which slugs exist.
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }

  const valid = await verifyPassword(password, business.passwordHash);
  if (!valid) {
    return NextResponse.json({ error: "Incorrect password." }, { status: 401 });
  }

  const token = createSessionToken(businessSlug);
  const response = NextResponse.json({ success: true });
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12, // 12 hours — matches SESSION_DURATION_MS in lib/auth.ts
  });
  return response;
}
