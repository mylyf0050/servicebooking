import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex min-h-screen max-w-xl flex-col items-center justify-center gap-6 px-6 text-center">
      <div>
        <p className="font-mono text-xs uppercase tracking-[0.2em] text-teal">
          Booking + Deposits
        </p>
        <h1 className="mt-2 font-display text-4xl font-semibold">
          Every business gets its own booking page.
        </h1>
        <p className="mt-3 text-ink/70">
          This is the shared shell. A real business lives at{" "}
          <code className="font-mono text-sm">/its-slug</code>.
        </p>
      </div>
      <Link
        href="/blessed-touch"
        className="ticket-stub stub-select-transition inline-flex items-center gap-3 px-6 py-3 font-display text-lg font-medium hover:border-teal"
      >
        View the seeded demo →
      </Link>
    </main>
  );
}
