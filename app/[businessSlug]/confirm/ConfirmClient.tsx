"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";

type Status = "checking" | "confirmed" | "pending" | "not_found";

export function ConfirmClient({ businessSlug }: { businessSlug: string }) {
  const searchParams = useSearchParams();
  const bookingId = searchParams.get("bookingId");
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    if (!bookingId) {
      setStatus("not_found");
      return;
    }

    let cancelled = false;
    let attempts = 0;

    async function poll() {
      try {
        const res = await fetch(`/api/bookings/${bookingId}`);
        if (!res.ok) {
          if (!cancelled) setStatus("not_found");
          return;
        }
        const data = await res.json();
        if (cancelled) return;

        if (data.depositPaid) {
          setStatus("confirmed");
          return;
        }

        attempts += 1;
        if (attempts >= 8) {
          setStatus("pending");
          return;
        }
        setTimeout(poll, 2000);
      } catch {
        if (!cancelled) setStatus("pending");
      }
    }

    poll();
    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
      {status === "checking" && (
        <>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-teal">One moment</p>
          <h1 className="font-display text-2xl font-semibold">Confirming your payment…</h1>
        </>
      )}

      {status === "confirmed" && (
        <>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-teal">Reserved</p>
          <h1 className="font-display text-2xl font-semibold">Your slot is confirmed.</h1>
          <p className="text-sm text-ink/60">
            We&apos;ll text you a reminder before your appointment.
          </p>
        </>
      )}

      {status === "pending" && (
        <>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-gold">
            Still confirming
          </p>
          <h1 className="font-display text-2xl font-semibold">
            Payment is taking a little longer than usual.
          </h1>
          <p className="text-sm text-ink/60">
            If your Mobile Money prompt went through, this page will update shortly. You can
            also contact the business directly to confirm.
          </p>
        </>
      )}

      {status === "not_found" && (
        <h1 className="font-display text-2xl font-semibold">We couldn&apos;t find that booking.</h1>
      )}

      <Link href={`/${businessSlug}`} className="mt-4 font-mono text-sm text-teal underline">
        ← Back to booking page
      </Link>
    </main>
  );
}
