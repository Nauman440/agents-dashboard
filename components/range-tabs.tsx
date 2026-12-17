"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const RANGES = [
  { key: "today", label: "Today" },
  { key: "7d", label: "7 days" },
  { key: "30d", label: "30 days" },
] as const;

export function RangeTabs() {
  const pathname = usePathname();
  const params = useSearchParams();
  const current = params.get("range") ?? "7d";

  return (
    <div className="inline-flex rounded-full border border-line bg-surface p-1" role="navigation" aria-label="Date range">
      {RANGES.map((range) => {
        const active = current === range.key || (range.key === "7d" && current !== "today" && current !== "30d");
        const next = new URLSearchParams(params.toString());
        next.set("range", range.key);
        return (
          <Link
            key={range.key}
            href={`${pathname}?${next.toString()}`}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-3 py-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
              active ? "bg-ink text-bg" : "text-muted hover:text-ink"
            }`}
          >
            {range.label}
          </Link>
        );
      })}
    </div>
  );
}

export function RangeFallback() {
  return (
    <div className="inline-flex rounded-full border border-line bg-surface p-1" aria-hidden>
      {RANGES.map((range) => (
        <span key={range.key} className="px-3 py-1 text-sm text-muted">
          {range.label}
        </span>
      ))}
    </div>
  );
}
