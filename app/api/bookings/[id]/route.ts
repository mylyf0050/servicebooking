import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { verifySessionToken, SESSION_COOKIE } from "@/lib/auth";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const booking = await prisma.booking.findUnique({
    where: { id },
    select: { id: true, status: true, depositPaid: true },
  });

  if (!booking) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  return NextResponse.json(booking);
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;

  const existing = await prisma.booking.findUnique({
    where: { id },
    include: { business: { select: { slug: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  }

  // Only that business's logged-in owner can change a booking's status —
  // this closes the gap where any caller who knew a booking id could mark
  // it complete or no-show.
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (!verifySessionToken(sessionToken, existing.business.slug)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const body = await request.json();
  const { status } = body as { status?: string };

  const allowed = ["COMPLETED", "NO_SHOW", "CANCELLED"];
  if (!status || !allowed.includes(status)) {
    return NextResponse.json({ error: "Invalid status." }, { status: 400 });
  }

  const booking = await prisma.booking.update({
    where: { id },
    data: { status: status as "COMPLETED" | "NO_SHOW" | "CANCELLED" },
  });

  return NextResponse.json(booking);
}
