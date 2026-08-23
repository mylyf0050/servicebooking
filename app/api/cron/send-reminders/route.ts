import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { sendSms } from "@/lib/arkesel";
import { isAuthorizedCronRequest } from "@/lib/cron-auth";
import { REMINDER_LEAD_HOURS } from "@/lib/constants";

function formatAppointmentTime(date: Date): string {
  // Ghana runs UTC+0, so formatting in UTC gives the correct local time.
  return date.toLocaleString("en-GB", {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
}

/**
 * Intended to be hit on a schedule (see vercel.json). Finds CONFIRMED,
 * paid bookings starting within the next REMINDER_LEAD_HOURS that haven't
 * been reminded yet, texts each customer, and marks them as reminded so
 * the same booking is never texted twice regardless of how often this runs.
 */
export async function GET(request: NextRequest) {
  if (!isAuthorizedCronRequest(request)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const windowEnd = new Date(Date.now() + REMINDER_LEAD_HOURS * 60 * 60 * 1000);

  const dueBookings = await prisma.booking.findMany({
    where: {
      status: "CONFIRMED",
      depositPaid: true,
      reminderSentAt: null,
      startTime: { gt: new Date(), lte: windowEnd },
    },
    include: { business: true, service: true },
  });

  let sent = 0;
  const failures: { bookingId: string; error: string }[] = [];

  for (const booking of dueBookings) {
    try {
      const message =
        `Hi ${booking.customerName}, reminder: your ${booking.service.name} at ` +
        `${booking.business.name} is on ${formatAppointmentTime(booking.startTime)}. See you then!`;

      await sendSms(booking.customerPhone, message);

      await prisma.booking.update({
        where: { id: booking.id },
        data: { reminderSentAt: new Date() },
      });
      sent += 1;
    } catch (err) {
      // One failed SMS shouldn't stop the rest of the batch from sending.
      failures.push({
        bookingId: booking.id,
        error: err instanceof Error ? err.message : "Unknown error.",
      });
    }
  }

  return NextResponse.json({ checked: dueBookings.length, sent, failures });
}
