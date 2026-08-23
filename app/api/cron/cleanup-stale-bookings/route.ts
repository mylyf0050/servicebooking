import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { SLOT_BLOCK_GRACE_MINUTES } from "@/lib/constants";

/**
 * Intended to be hit on a schedule (see vercel.json). The availability
 * check already stops treating an old unpaid PENDING booking as blocking
 * after SLOT_BLOCK_GRACE_MINUTES, but the row itself sticks around unless
 * something actually cancels it — this does that, so the dashboard doesn't
 * slowly fill up with abandoned checkouts.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const staleBefore = new Date(Date.now() - SLOT_BLOCK_GRACE_MINUTES * 60 * 1000);

  const result = await prisma.booking.updateMany({
    where: {
      status: "PENDING",
      depositPaid: false,
      createdAt: { lt: staleBefore },
    },
    data: { status: "CANCELLED" },
  });

  return NextResponse.json({ cancelled: result.count });
}
