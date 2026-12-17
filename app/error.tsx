"use client";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6">
      <h1 className="font-display text-3xl tracking-tight">The report failed to load</h1>
      <p className="mt-3 max-w-xl text-sm leading-6 text-muted">
        Try the page again. If it keeps failing, the metrics source may be unreachable.
      </p>
      <button
        type="button"
        onClick={reset}
        className="mt-4 rounded-full bg-ink px-4 py-2 text-sm text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
      >
        Try again
      </button>
    </section>
  );
}
