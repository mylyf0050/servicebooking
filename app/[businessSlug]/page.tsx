import { notFound } from "next/navigation";
import type { Service } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { BookingFlow } from "./BookingFlow";

export default async function BusinessBookingPage({
  params,
}: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await params;

  const business = await prisma.business.findUnique({
    where: { slug: businessSlug },
    include: {
      services: { orderBy: { createdAt: "asc" } },
    },
  });

  if (!business) notFound();

  return (
    <main className="mx-auto max-w-xl px-4 py-10">
      <header className="mb-8">
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-teal">
          Book your appointment
        </p>
        <h1 className="mt-1 font-display text-3xl font-semibold">{business.name}</h1>
        <p className="mt-1 text-sm text-ink/60">
          Pick a service, choose a time, and reserve it with a deposit.
        </p>
      </header>

      <BookingFlow
        businessId={business.id}
        businessSlug={business.slug}
        services={business.services.map((s: Service) => ({
          id: s.id,
          name: s.name,
          durationMinutes: s.durationMinutes,
          price: Number(s.price),
          depositAmount: Number(s.depositAmount),
        }))}
      />
    </main>
  );
}
