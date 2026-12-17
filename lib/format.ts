import { monthShort, REPORT_TIME_ZONE, zonedParts } from "@/lib/time";

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US").format(value);
}

export function formatAverage(value: number | null): string {
  if (value === null) return "—";
  return value.toFixed(1);
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${Math.max(1, minutes)}m`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours}h ${remainder}m` : `${hours}h`;
}

export function formatWhen(iso: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: REPORT_TIME_ZONE,
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatClock(instant: Date): string {
  return `${formatWhen(instant.toISOString())} CT`;
}

export function formatSpan(start: Date, endInclusive: Date): string {
  const a = zonedParts(start);
  const b = zonedParts(endInclusive);
  const left = `${monthShort(a.month)} ${a.day}`;
  const right = `${monthShort(b.month)} ${b.day}`;
  if (a.year === b.year && a.month === b.month && a.day === b.day) {
    return `${left}, ${a.year}`;
  }
  if (a.year === b.year) return `${left} – ${right}, ${a.year}`;
  return `${left}, ${a.year} – ${right}, ${b.year}`;
}

export function formatDelta(current: number, previous: number): {
  text: string;
  tone: "up" | "down" | "flat";
} {
  if (current === previous) return { text: "No change", tone: "flat" };
  if (previous === 0) return { text: `+${formatNumber(current)}`, tone: current > 0 ? "up" : "down" };
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return { text: "No change", tone: "flat" };
  return { text: `${pct > 0 ? "+" : ""}${pct}%`, tone: pct > 0 ? "up" : "down" };
}

export function formatPercent(numerator: number, denominator: number): string {
  if (denominator <= 0) return "—";
  return `${Math.round((numerator / denominator) * 100)}%`;
}

export function listNames(names: string[]): string {
  const unique = [...new Set(names.filter(Boolean))];
  if (unique.length === 0) return "";
  if (unique.length === 1) return unique[0];
  if (unique.length === 2) return `${unique[0]} and ${unique[1]}`;
  return `${unique.slice(0, -1).join(", ")}, and ${unique[unique.length - 1]}`;
}

export function previewNames(names: string[]): string {
  const unique = [...new Set(names.filter(Boolean))];
  if (unique.length <= 3) return listNames(unique);
  return `${listNames(unique.slice(0, 3))}, and ${unique.length - 3} more`;
}
