"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/agents", label: "Agents" },
  { href: "/pipeline", label: "Pipeline" },
];

function rangeOf(value: string | null): string {
  if (value === "today" || value === "30d" || value === "7d") return value;
  return "7d";
}

export function NavLinks({ orientation }: { orientation: "row" | "col" }) {
  const pathname = usePathname();
  const params = useSearchParams();
  const range = rangeOf(params.get("range"));
  const agent = params.get("agent");

  return (
    <nav
      aria-label="Report"
      className={orientation === "col" ? "flex flex-col gap-1" : "flex gap-1 overflow-x-auto"}
    >
      {LINKS.map((link) => {
        const active = link.href === "/" ? pathname === "/" : pathname.startsWith(link.href);
        const query = new URLSearchParams();
        query.set("range", range);
        if (link.href === "/agents" && agent) query.set("agent", agent);
        return (
          <Link
            key={link.href}
            href={`${link.href}?${query.toString()}`}
            aria-current={active ? "page" : undefined}
            className={`rounded-xl px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
              orientation === "row" ? "shrink-0" : ""
            } ${active ? "bg-ink text-bg" : "text-muted hover:bg-surface hover:text-ink"}`}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

export function NavFallback({ orientation }: { orientation: "row" | "col" }) {
  return (
    <div className={orientation === "col" ? "flex flex-col gap-1" : "flex gap-1"} aria-hidden>
      {LINKS.map((link) => (
        <span key={link.href} className="rounded-xl px-3 py-2 text-sm text-muted">
          {link.label}
        </span>
      ))}
    </div>
  );
}
