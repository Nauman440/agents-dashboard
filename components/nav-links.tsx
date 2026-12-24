"use client";

import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/leads", label: "Leads" },
  { href: "/social", label: "Social Queue" },
  { href: "/content", label: "Content Creator" },
  { href: "/instagram", label: "Instagram Growth" },
  { href: "/linkedin", label: "LinkedIn Outreach" },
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
        if (link.href !== "/leads" && link.href !== "/social" && link.href !== "/content" && link.href !== "/instagram" && link.href !== "/linkedin") {
          query.set("range", range);
        }
        if (link.href === "/agents" && agent) query.set("agent", agent);
        if (link.href === "/leads" && (params.get("niche") === "hvac" || params.get("niche") === "dental")) {
          query.set("niche", params.get("niche") ?? "");
        }
        const search = query.toString();
        return (
          <Link
            key={link.href}
            href={search ? `${link.href}?${search}` : link.href}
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
