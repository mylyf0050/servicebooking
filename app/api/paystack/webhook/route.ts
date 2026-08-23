import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { verifyWebhookSignature } from "@/lib/paystack";

export async function POST(request: NextRequest) {
  // Read the raw body text (not request.json()) — the signature is computed
  // over the exact bytes Paystack sent, and re-serializing a parsed object
  // could produce a different string that fails verification.
  const rawBody = await request.text();
  const signature = request.headers.get("x-paystack-signature");

  if (!verifyWebhookSignature(rawBody, signature)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 401 });
  }

  const event = JSON.parse(rawBody);

  if (event.event === "charge.success") {
    const reference: string = event.data.reference;

    const booking = await prisma.booking.findUnique({ where: { paystackReference: reference } });

    if (booking && !booking.depositPaid) {
      await prisma.booking.update({
        where: { id: booking.id },
        data: { depositPaid: true, status: "CONFIRMED" },
      });
    }
  }

  // Acknowledge quickly regardless of event type — Paystack retries if it
  // doesn't get a fast 200, and charge.success is the only event this app
  // acts on so far.
  return NextResponse.json({ received: true });
}
