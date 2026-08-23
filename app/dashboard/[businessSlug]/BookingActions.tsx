"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function BookingActions({
  bookingId,
  status,
}: {
  bookingId: string;
  status: string;
}) {
  const router = useRouter();
  const [updating, setUpdating] = useState(false);

  async function updateStatus(newStatus: "COMPLETED" | "NO_SHOW") {
    setUpdating(true);
    try {
      await fetch(`/api/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      router.refresh();
    } finally {
      setUpdating(false);
    }
  }

  if (status === "COMPLETED" || status === "NO_SHOW" || status === "CANCELLED") {
    return null;
  }

  return (
    <div className="flex shrink-0 gap-2">
      <button
        onClick={() => updateStatus("COMPLETED")}
        disabled={updating}
        className="rounded-md border border-teal px-2 py-1 font-mono text-xs text-teal disabled:opacity-50"
      >
        Done
      </button>
      <button
        onClick={() => updateStatus("NO_SHOW")}
        disabled={updating}
        className="rounded-md border border-rust px-2 py-1 font-mono text-xs text-rust disabled:opacity-50"
      >
        No-show
      </button>
    </div>
  );
}
