import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-3 px-6 text-center">
      <p className="font-mono text-xs uppercase tracking-[0.2em] text-teal">404</p>
      <h1 className="font-display text-2xl font-semibold">We couldn&apos;t find that page.</h1>
      <p className="text-sm text-ink/60">Check the link, or head back to the homepage.</p>
      <Link href="/" className="mt-2 font-mono text-sm text-teal underline">
        ← Back home
      </Link>
    </main>
  );
}
