import Link from "next/link";
import type { ReactNode } from "react";
import type { ActivityItem, Report } from "@/lib/data/report";
import type { RunStatus } from "@/lib/data/types";
import { formatDelta, formatDuration, formatNumber, formatPercent, formatWhen } from "@/lib/format";

export function PageHeader({
  title,
  lede,
  sourceLabel,
}: {
  title: string;
  lede: string;
  sourceLabel: string;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="font-display text-4xl tracking-tight text-ink sm:text-5xl">{title}</h1>
        <p className="mt-2 text-sm leading-6 text-muted sm:text-base">{lede}</p>
      </div>
      <p className="rounded-full border border-line bg-surface px-3 py-1 text-xs font-medium tracking-[0.14em] text-muted uppercase">
        {sourceLabel}
      </p>
    </header>
  );
}

export function SampleNote({ report }: { report: Report }) {
  if (report.source.kind !== "sample") return null;
  return (
    <div className="flex gap-3 rounded-2xl border border-line bg-accent-soft px-4 py-3 text-sm text-ink">
      <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-mark" aria-hidden />
      <p>
        <span className="font-semibold">Sample data.</span> {report.source.detail} The label stays until{" "}
        <code className="font-mono text-[0.85em]">METRICS_SOURCE</code> is changed.
      </p>
    </div>
  );
}

export function Panel({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-2xl tracking-tight">{title}</h2>
        {aside ? <p className="text-sm text-muted">{aside}</p> : null}
      </div>
      {children}
    </section>
  );
}

export function DataError({ message, live = false }: { message: string; live?: boolean }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6">
      <h1 className="font-display text-3xl tracking-tight">
        {live ? "Live sheet unavailable" : "Metrics source unavailable"}
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-6">{message}</p>
      <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
        {live
          ? "No sample numbers are shown in their place."
          : "Check METRICS_SOURCE and the matching variables in the README."}
      </p>
    </section>
  );
}

const STATUS_LABEL: Record<RunStatus, string> = {
  success: "Success",
  failure: "Failed",
  partial: "Partial",
};

const STATUS_CLASS: Record<RunStatus, string> = {
  success: "bg-good-bg text-good",
  failure: "bg-bad-bg text-bad",
  partial: "bg-warn-bg text-warn",
};

export function StatusBadge({ status }: { status: RunStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLASS[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

export function Sparkline({ values }: { values: number[] }) {
  const points = values.length === 1 ? [values[0], values[0]] : values;
  if (points.length === 0) return null;
  const max = Math.max(...points, 1);
  const width = 120;
  const height = 36;
  const path = points
    .map((value, index) => {
      const x = (index / (points.length - 1)) * width;
      const y = height - 3 - (value / max) * (height - 8);
      return `${index === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-9 w-full text-mark" aria-hidden>
      <path d={path} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function KpiGrid({ report }: { report: Report }) {
  return (
    <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
      {report.kpis.map((kpi) => {
        const delta = formatDelta(kpi.value, kpi.previous);
        const tone = delta.tone === "up" ? "text-good" : delta.tone === "down" ? "text-bad" : "text-muted";
        return (
          <article key={kpi.key} className="rounded-2xl border border-line bg-surface p-4">
            <h2 className="text-xs font-medium tracking-[0.14em] text-muted uppercase">{kpi.label}</h2>
            <p className="mt-3 font-mono text-3xl tracking-tight tabular-nums">{formatNumber(kpi.value)}</p>
            <p className="mt-1 text-xs text-muted">{kpi.hint}</p>
            <p className="mt-3 text-sm">
              <span className={tone}>{delta.text}</span>{" "}
              <span className="text-muted">{report.range.compareLabel}</span>
            </p>
            <div className="mt-3">
              <Sparkline values={kpi.spark} />
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function ActivityList({ items }: { items: ActivityItem[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-muted">No runs in this range.</p>;
  }
  return (
    <ol className="divide-y divide-line">
      {items.map((item) => (
        <li key={item.id} className="grid gap-2 py-4 sm:grid-cols-[9.5rem_minmax(0,1fr)_auto] sm:gap-4">
          <div>
            <p className="text-sm font-medium">{item.agentName}</p>
            <p className="text-xs text-muted">{formatWhen(item.startedAt)}</p>
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{item.title}</p>
              <StatusBadge status={item.status} />
            </div>
            <p className="mt-1 text-sm leading-6 text-muted">{item.detail}</p>
          </div>
          <p className="font-mono text-xs text-muted sm:text-right">
            {item.output}
            {item.durationSec > 0 ? ` · ${formatDuration(item.durationSec)}` : ""}
          </p>
        </li>
      ))}
    </ol>
  );
}

export function Bars({
  series,
}: {
  series: { label: string; value: number }[];
}) {
  const max = Math.max(...series.map((point) => point.value), 1);
  const step = series.length <= 8 ? 1 : Math.ceil(series.length / 6);
  return (
    <div>
      <div className="flex h-36 items-end gap-1">
        {series.map((point, index) => (
          <div key={`${point.label}-${index}`} className="flex h-full min-w-0 flex-1 items-end" title={`${point.label}: ${point.value}`}>
            <div
              className="w-full rounded-sm bg-mark"
              style={{ height: point.value > 0 ? `${Math.max(6, (point.value / max) * 100)}%` : "0%" }}
            />
          </div>
        ))}
      </div>
      <div className="mt-2 flex">
        {series.map((point, index) => (
          <span key={`${point.label}-label-${index}`} className="flex-1 truncate text-center text-[10px] text-muted">
            {index % step === 0 || index === series.length - 1 ? point.label : ""}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SplitList({
  items,
  empty = "None in this range.",
}: {
  items: { label: string; value: number }[];
  empty?: string;
}) {
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (total === 0) return <p className="text-sm text-muted">{empty}</p>;
  const max = Math.max(...items.map((item) => item.value), 1);
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.label}>
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span>{item.label}</span>
            <span className="font-mono tabular-nums">
              {formatNumber(item.value)}
              <span className="text-muted"> · {formatPercent(item.value, total)}</span>
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-line">
            <div className="h-full rounded-full bg-ink/80" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function AgentLink({
  href,
  active,
  name,
  role,
  figure,
}: {
  href: string;
  active: boolean;
  name: string;
  role: string;
  figure: string;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "true" : undefined}
      className={`block shrink-0 rounded-2xl border px-3 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark lg:w-full ${
        active ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:border-ink/30"
      }`}
    >
      <span className="block text-sm font-semibold">{name}</span>
      <span className={`mt-0.5 block text-xs ${active ? "text-bg/75" : "text-muted"}`}>{role}</span>
      <span className="mt-2 block font-mono text-xs tabular-nums">{figure}</span>
    </Link>
  );
}
