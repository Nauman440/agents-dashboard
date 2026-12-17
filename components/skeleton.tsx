export function ReportSkeleton() {
  return (
    <div className="space-y-4" aria-busy="true" aria-live="polite">
      <p className="sr-only">Loading the report.</p>
      <div className="h-20 w-2/3 animate-pulse rounded-2xl bg-line" />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, index) => (
          <div key={index} className="h-36 animate-pulse rounded-2xl bg-line" />
        ))}
      </div>
      <div className="h-80 animate-pulse rounded-2xl bg-line" />
    </div>
  );
}
