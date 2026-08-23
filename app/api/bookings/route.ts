import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { initializeTransaction, generateBookingReference } from "@/lib/paystack";

class SlotTakenError extends Error {}

function isSerializationFailure(err: unknown): boolean {
  // Postgres raises serialization_failure (or a deadlock) when two
  // Serializable transactions race for the same slot. Prisma surfaces this
  // as P2034 in most cases; the message check is a fallback in case it
  // bubbles up as a raw driver error instead.
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2034") {
    return true;
  }
  return err instanceof Error && /could not serialize access|deadlock detected/i.test(err.message);
}

export async function POST(request: NextRequest) {
  const body = await request.json();
  const {
    businessId,
    businessSlug,
    serviceId,
    startTime,
    customerName,
    customerPhone,
    customerEmail,
  } = body;

  if (!businessId || !serviceId || !startTime || !customerName || !customerPhone) {
    return NextResponse.json({ error: "Missing required fields." }, { status: 400 });
  }

  const [business, service] = await Promise.all([
    prisma.business.findUnique({ where: { id: businessId } }),
    prisma.service.findUnique({ where: { id: serviceId } }),
  ]);

  if (!business || !service || service.businessId !== businessId) {
    return NextResponse.json({ error: "Service not found." }, { status: 404 });
  }

  const start = new Date(startTime);
  if (Number.isNaN(start.getTime())) {
    return NextResponse.json({ error: "Invalid start time." }, { status: 400 });
  }
  const end = new Date(start.getTime() + service.durationMinutes * 60 * 1000);

  // Never trust that a slot the client fetched earlier is still valid —
  // re-check both business hours and "hasn't already passed" server-side.
  // Hours are compared in UTC since Ghana runs UTC+0 (see
  // app/api/availability/route.ts for the same convention).
  const openMs = Date.UTC(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate(),
    business.openHour,
  );
  const closeMs = Date.UTC(
    start.getUTCFullYear(),
    start.getUTCMonth(),
    start.getUTCDate(),
    business.closeHour,
  );
  if (start.getTime() < openMs || end.getTime() > closeMs) {
    return NextResponse.json({ error: "That time falls outside business hours." }, { status: 400 });
  }
  if (start.getTime() < Date.now()) {
    return NextResponse.json({ error: "That time has already passed." }, { status: 400 });
  }

  const reference = generateBookingReference();
  // Paystack requires an email even for Mobile Money checkouts. Most
  // customers here will only have a phone number, so fall back to a
  // placeholder tied to their phone rather than blocking the booking.
  const email = customerEmail?.trim() || `${customerPhone.replace(/\D/g, "")}@guest.booking.local`;

  let booking;
  try {
    // Wrapped in a Serializable transaction so two customers racing for the
    // same slot can't both pass the conflict check — Postgres aborts the
    // loser with a serialization error, which we catch below and turn into
    // an ordinary "slot taken" response instead of a 500.
    booking = await prisma.$transaction(
      async (tx) => {
        const conflict = await tx.booking.findFirst({
          where: {
            businessId,
            status: { not: "CANCELLED" },
            startTime: { lt: end },
            endTime: { gt: start },
          },
        });

        if (conflict) throw new SlotTakenError();

        return tx.booking.create({
          data: {
            businessId,
            serviceId,
            customerName,
            customerPhone,
            customerEmail: customerEmail || null,
            startTime: start,
            endTime: end,
            depositAmount: service.depositAmount,
            paystackReference: reference,
          },
        });
      },
      { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
    );
  } catch (err) {
    if (err instanceof SlotTakenError || isSerializationFailure(err)) {
      return NextResponse.json(
        { error: "That slot was just taken. Please pick another time." },
        { status: 409 },
      );
    }
    throw err;
  }

  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || request.nextUrl.origin;

  try {
    const transaction = await initializeTransaction({
      email,
      amountInPesewas: Math.round(Number(service.depositAmount) * 100),
      reference,
      callbackUrl: `${baseUrl}/${businessSlug}/confirm?bookingId=${booking.id}`,
      metadata: { bookingId: booking.id, businessId },
    });

    return NextResponse.json({ authorizationUrl: transaction.authorization_url });
  } catch (err) {
    // Roll back the booking if we couldn't even start the payment, so it
    // doesn't sit around blocking the slot for nothing.
    await prisma.booking.delete({ where: { id: booking.id } });
    const message = err instanceof Error ? err.message : "Could not start payment.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
