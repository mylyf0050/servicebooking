import { NextRequest, NextResponse } from "next/server";
import type { BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { SLOT_BLOCK_GRACE_MINUTES } from "@/lib/constants";

// Ghana (Africa/Accra) runs UTC+0 year-round, no DST. Rather than relying
// on the server process's local timezone lining up with that (true on most
// hosts by default, but not guaranteed — Prisma's DateTime columns are
// timezone-naive UTC instants under the hood), every date computed here
// uses explicit UTC methods (Date.UTC / getUTC* / setUTC*) so the slot grid
// is correct regardless of how the deployment environment is configured.
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const businessId = searchParams.get("businessId");
  const serviceId = searchParams.get("serviceId");
  const dateStr = searchParams.get("date"); // "YYYY-MM-DD"

  if (!businessId || !serviceId || !dateStr) {
    return NextResponse.json(
      { error: "businessId, serviceId, and date are required." },
      { status: 400 },
    );
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return NextResponse.json({ error: "date must be in YYYY-MM-DD format." }, { status: 400 });
  }

  const [business, service] = await Promise.all([
    prisma.business.findUnique({ where: { id: businessId } }),
    prisma.service.findUnique({ where: { id: serviceId } }),
  ]);

  if (!business || !service || service.businessId !== business.id) {
    return NextResponse.json({ error: "Business or service not found." }, { status: 404 });
  }

  const [year, month, day] = dateStr.split("-").map(Number);
  const dayStart = new Date(Date.UTC(year, month - 1, day));
  const dayEnd = new Date(Date.UTC(year, month - 1, day + 1));

  const existingBookings: {
    startTime: Date;
    endTime: Date;
    status: BookingStatus;
    depositPaid: boolean;
    createdAt: Date;
  }[] = await prisma.booking.findMany({
    where: {
      businessId,
      startTime: { gte: dayStart, lt: dayEnd },
      status: { not: "CANCELLED" },
    },
    select: { startTime: true, endTime: true, status: true, depositPaid: true, createdAt: true },
  });

  const graceMs = SLOT_BLOCK_GRACE_MINUTES * 60 * 1000;
  const now = Date.now();

  const blockingBookings = existingBookings.filter((b) => {
    if (b.status === "PENDING" && !b.depositPaid) {
      return now - b.createdAt.getTime() < graceMs;
    }
    return true; // CONFIRMED, COMPLETED, NO_SHOW all block the slot
  });

  const slotMs = service.durationMinutes * 60 * 1000;
  const slots: { start: string; label: string }[] = [];

  const dayCloses = Date.UTC(year, month - 1, day, business.closeHour, 0, 0);
  let cursorMs = Date.UTC(year, month - 1, day, business.openHour, 0, 0);

  while (cursorMs + slotMs <= dayCloses) {
    const slotStart = new Date(cursorMs);
    const slotEnd = new Date(cursorMs + slotMs);
    const isPast = slotStart.getTime() < now;

    const overlaps = blockingBookings.some((b) => slotStart < b.endTime && slotEnd > b.startTime);

    if (!isPast && !overlaps) {
      slots.push({
        start: slotStart.toISOString(),
        label: slotStart.toLocaleTimeString("en-US", {
          hour: "numeric",
          minute: "2-digit",
          timeZone: "UTC",
        }),
      });
    }

    cursorMs += slotMs;
  }

  return NextResponse.json({ slots });
}
