"use client";

import { useEffect, useMemo, useState } from "react";

interface Service {
  id: string;
  name: string;
  durationMinutes: number;
  price: number;
  depositAmount: number;
}

interface Props {
  businessId: string;
  businessSlug: string;
  services: Service[];
}

interface Slot {
  start: string; // ISO
  label: string; // "9:00 AM"
}

function formatMoney(amount: number) {
  return `GHS ${amount.toFixed(2)}`;
}

function nextDays(count: number): Date[] {
  const days: Date[] = [];
  const now = new Date();
  // Ghana runs UTC+0, so its "today" is today's UTC date regardless of the
  // browser's own timezone — computing this from UTC components (rather
  // than the browser's local midnight) keeps a customer far from UTC+0 from
  // seeing a day off by one.
  const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  for (let i = 0; i < count; i++) {
    const d = new Date(today);
    d.setUTCDate(d.getUTCDate() + i);
    days.push(d);
  }
  return days;
}

function dayLabel(date: Date, index: number) {
  if (index === 0) return "Today";
  if (index === 1) return "Tomorrow";
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", timeZone: "UTC" });
}

export function BookingFlow({ businessId, businessSlug, services }: Props) {
  const days = useMemo(() => nextDays(7), []);

  const [selectedServiceId, setSelectedServiceId] = useState<string | null>(null);
  const [selectedDayIndex, setSelectedDayIndex] = useState(0);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState<string | null>(null);

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedService = services.find((s) => s.id === selectedServiceId) ?? null;
  const selectedDay = days[selectedDayIndex];

  useEffect(() => {
    if (!selectedServiceId) return;
    setSelectedSlot(null);
    setSlotsLoading(true);
    setError(null);

    const dateStr = selectedDay.toISOString().slice(0, 10);
    fetch(
      `/api/availability?businessId=${businessId}&serviceId=${selectedServiceId}&date=${dateStr}`,
    )
      .then((res) => {
        if (!res.ok) throw new Error("Could not load available times.");
        return res.json();
      })
      .then((data: { slots: Slot[] }) => setSlots(data.slots))
      .catch((err) => setError(err instanceof Error ? err.message : "Something went wrong."))
      .finally(() => setSlotsLoading(false));
  }, [selectedServiceId, selectedDayIndex, businessId, selectedDay]);

  async function handleSubmit() {
    if (!selectedService || !selectedSlot) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      setError("Enter your name and phone number to reserve this slot.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId,
          businessSlug,
          serviceId: selectedService.id,
          startTime: selectedSlot,
          customerName,
          customerPhone,
          customerEmail: customerEmail || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not create the booking.");

      window.location.href = data.authorizationUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
      setSubmitting(false);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      {/* Step 1: service picker */}
      <section>
        <h2 className="mb-3 font-display text-sm font-semibold uppercase tracking-wide text-ink/60">
          1. Choose a service
        </h2>
        <div className="flex gap-4 overflow-x-auto pb-2">
          {services.map((service) => {
            const active = service.id === selectedServiceId;
            return (
              <button
                key={service.id}
                onClick={() => setSelectedServiceId(service.id)}
                className={`ticket-stub stub-select-transition shrink-0 px-4 py-3 text-left ${
                  active ? "border-teal shadow-md" : ""
                }`}
                style={{ minWidth: 168 }}
              >
                <p className="font-display text-base font-medium">{service.name}</p>
                <p className="mt-1 font-mono text-xs text-ink/60">
                  {service.durationMinutes} min
                </p>
                <p className="mt-2 font-mono text-sm">{formatMoney(service.price)}</p>
                <p className="font-mono text-xs text-gold">
                  {formatMoney(service.depositAmount)} deposit
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Step 2: date + time */}
      {selectedService && (
        <section>
          <h2 className="mb-3 font-display text-sm font-semibold uppercase tracking-wide text-ink/60">
            2. Pick a time
          </h2>
          <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
            {days.map((day, index) => (
              <button
                key={day.toISOString()}
                onClick={() => setSelectedDayIndex(index)}
                className={`shrink-0 rounded-full border px-3 py-1.5 font-mono text-xs ${
                  index === selectedDayIndex
                    ? "border-teal bg-teal text-white"
                    : "border-line text-ink/70"
                }`}
              >
                {dayLabel(day, index)}
              </button>
            ))}
          </div>

          {slotsLoading && <p className="text-sm text-ink/50">Loading times…</p>}

          {!slotsLoading && slots.length === 0 && (
            <p className="text-sm text-ink/50">No times left this day — try another.</p>
          )}

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {slots.map((slot) => {
              const active = slot.start === selectedSlot;
              return (
                <button
                  key={slot.start}
                  onClick={() => setSelectedSlot(slot.start)}
                  className={`slot-chip stub-select-transition py-2 text-center font-mono text-sm ${
                    active ? "border-teal bg-teal text-white" : ""
                  }`}
                >
                  {slot.label}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Step 3: reserve with deposit */}
      {selectedService && selectedSlot && (
        <section className="ticket-stub ticket-perforation p-5">
          <h2 className="mb-3 font-display text-sm font-semibold uppercase tracking-wide text-ink/60">
            3. Reserve your slot
          </h2>

          <div className="mb-4 flex flex-col gap-3">
            <input
              type="text"
              placeholder="Your name"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-teal focus:ring-2 focus:ring-teal"
            />
            <input
              type="tel"
              placeholder="Phone number (for reminders)"
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-teal focus:ring-2 focus:ring-teal"
            />
            <input
              type="email"
              placeholder="Email (optional)"
              value={customerEmail}
              onChange={(e) => setCustomerEmail(e.target.value)}
              className="rounded-lg border border-line px-3 py-2 text-sm outline-none focus:border-teal focus:ring-2 focus:ring-teal"
            />
          </div>

          <div className="mb-4 flex items-center justify-between font-mono text-sm">
            <span className="text-ink/60">Deposit due now</span>
            <span className="font-medium text-gold">
              {formatMoney(selectedService.depositAmount)}
            </span>
          </div>

          {error && <p className="mb-3 text-sm text-rust">{error}</p>}

          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="w-full rounded-lg bg-gold py-3 font-display font-semibold text-ink transition hover:brightness-95 disabled:opacity-60"
          >
            {submitting ? "Redirecting to payment…" : "Reserve this slot"}
          </button>
        </section>
      )}
    </div>
  );
}
