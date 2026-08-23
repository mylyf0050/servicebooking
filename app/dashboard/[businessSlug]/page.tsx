import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { Booking, Service } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifySessionToken, SESSION_COOKIE } from "@/lib/auth";
import { BookingActions } from "./BookingActions";
import { LogoutButton } from "./LogoutButton";

type BookingWithService = Booking & { service: Service };

function startOfToday() {
  const now = new Date();
  // Ghana runs UTC+0, so "today" for the business is today's UTC date —
  // computed explicitly rather than relying on the server process's local
  // timezone setting.
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function endOfToday() {
  const d = startOfToday();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1));
}

function formatMoney(amount: number) {
  return `GHS ${amount.toFixed(2)}`;
}

function formatTime(date: Date) {
  return date.toLocaleTimeString("en-GB", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
}

const STATUS_STYLES: Record<string, string> = {
  PENDING: "text-gold",
  CONFIRMED: "text-teal",
  COMPLETED: "text-ink/50",
  NO_SHOW: "text-rust",
  CANCELLED: "text-ink/30",
};

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ businessSlug: string }>;
}) {
  const { businessSlug } = await params;

  const business = await prisma.business.findUnique({ where: { slug: businessSlug } });
  if (!business) notFound();

  // Authoritative check — proxy.ts already redirects logged-out visitors
  // before this page even renders, but that's a UX fast-path, not the real
  // guard (see the comment in proxy.ts for why). This is what actually
  // decides whether the query below runs.
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(SESSION_COOKIE)?.value;
  if (!verifySessionToken(sessionToken, businessSlug)) {
    redirect(`/dashboard/${businessSlug}/login`);
  }

  const todayStart = startOfToday();
  const todayEnd = endOfToday();

  const [todaysBookings, upcomingCount, depositsToday] = await Promise.all([
    prisma.booking.findMany({
      where: { businessId: business.id, startTime: { gte: todayStart, lt: todayEnd } },
      include: { service: true },
      orderBy: { startTime: "asc" },
    }),
    prisma.booking.count({
      where: {
        businessId: business.id,
        startTime: { gte: todayStart },
        status: { in: ["PENDING", "CONFIRMED"] },
      },
    }),
    prisma.booking.aggregate({
      where: {
        businessId: business.id,
        startTime: { gte: todayStart, lt: todayEnd },
        depositPaid: true,
      },
      _sum: { depositAmount: true },
    }),
  ]);

  const depositsTotal = Number(depositsToday._sum.depositAmount ?? 0);

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      {/*
        Gated by a shared password per business (see lib/auth.ts and
        scripts/set-password.ts) — good enough for one owner sharing one
        login, not a substitute for real per-user accounts if this grows
        past a single-owner pilot.
      */}
      <header className="mb-6 flex items-start justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-teal">
            Owner dashboard
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">{business.name}</h1>
        </div>
        <LogoutButton />
      </header>

      <section className="mb-8 grid grid-cols-3 gap-3">
        <div className="ticket-stub p-4 text-center">
          <p className="font-mono text-2xl font-semibold">{todaysBookings.length}</p>
          <p className="text-xs text-ink/60">Today</p>
        </div>
        <div className="ticket-stub p-4 text-center">
          <p className="font-mono text-2xl font-semibold text-gold">
            {formatMoney(depositsTotal)}
          </p>
          <p className="text-xs text-ink/60">Deposits today</p>
        </div>
        <div className="ticket-stub p-4 text-center">
          <p className="font-mono text-2xl font-semibold">{upcomingCount}</p>
          <p className="text-xs text-ink/60">Upcoming</p>
        </div>
      </section>

      <section>
        <h2 className="mb-3 font-display text-sm font-semibold uppercase tracking-wide text-ink/60">
          Today&apos;s bookings
        </h2>

        {todaysBookings.length === 0 && (
          <p className="text-sm text-ink/50">Nothing booked for today yet.</p>
        )}

        <div className="flex flex-col gap-3">
          {todaysBookings.map((booking: BookingWithService) => (
            <div
              key={booking.id}
              className="ticket-stub ticket-perforation flex items-center justify-between p-4"
            >
              <div>
                <p className="font-mono text-sm font-medium">{formatTime(booking.startTime)}</p>
                <p className="font-display text-base">{booking.service.name}</p>
                <p className="text-sm text-ink/60">
                  {booking.customerName} · {booking.customerPhone}
                </p>
                <p className={`mt-1 font-mono text-xs uppercase ${STATUS_STYLES[booking.status]}`}>
                  {booking.status.replace("_", " ")}
                  {booking.depositPaid ? " · deposit paid" : " · awaiting deposit"}
                </p>
              </div>
              <BookingActions bookingId={booking.id} status={booking.status} />
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
