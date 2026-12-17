"use client";

import { useState } from "react";
import type { ChartSeries } from "@/lib/chart-series";
import { formatNumber } from "@/lib/format";

export type { ChartSeries };

export interface ChartPoint {
  label: string;
  values: Record<string, number>;
}

const VB_W = 640;
const VB_H = 260;
const PAD = { top: 16, right: 12, bottom: 32, left: 36 };

function niceMax(value: number): number {
  if (value <= 1) return 1;
  const exponent = Math.floor(Math.log10(value));
  const base = 10 ** exponent;
  const fraction = value / base;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * base;
}

export function TrendChart({
  points,
  series,
  caption,
}: {
  points: ChartPoint[];
  series: ChartSeries[];
  caption: string;
}) {
  const initial = series.filter((item) => item.defaultOn).map((item) => item.key);
  const [enabled, setEnabled] = useState<string[]>(initial.length > 0 ? initial : series.slice(0, 1).map((item) => item.key));
  const [hover, setHover] = useState<number | null>(null);
  const active = series.filter((item) => enabled.includes(item.key));
  const peak = Math.max(0, ...points.flatMap((point) => active.map((item) => point.values[item.key] ?? 0)));
  const max = niceMax(peak);
  const innerW = VB_W - PAD.left - PAD.right;
  const innerH = VB_H - PAD.top - PAD.bottom;

  const xAt = (index: number) => {
    if (points.length <= 1) return PAD.left + innerW / 2;
    return PAD.left + (index / (points.length - 1)) * innerW;
  };
  const yAt = (value: number) => PAD.top + innerH - (value / max) * innerH;

  const toggle = (key: string) => {
    setEnabled((current) => {
      if (current.includes(key)) {
        return current.length === 1 ? current : current.filter((item) => item !== key);
      }
      return [...current, key];
    });
  };

  const labelStep = points.length <= 8 ? 1 : Math.ceil(points.length / 6);

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-2">
        {series.map((item) => {
          const on = enabled.includes(item.key);
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(item.key)}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
                on ? "border-ink bg-surface text-ink" : "border-line text-muted"
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
              {item.label}
            </button>
          );
        })}
      </div>
      <div className="relative">
        <svg
          viewBox={`0 0 ${VB_W} ${VB_H}`}
          className="h-64 w-full"
          role="img"
          aria-label={caption}
          onMouseLeave={() => setHover(null)}
          onMouseMove={(event) => {
            if (points.length === 0) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const ratio = (event.clientX - rect.left) / rect.width;
            const x = ratio * VB_W;
            const index =
              points.length <= 1
                ? 0
                : Math.round(((x - PAD.left) / innerW) * (points.length - 1));
            setHover(Math.max(0, Math.min(points.length - 1, index)));
          }}
        >
          {[0, 0.5, 1].map((tick) => {
            const y = yAt(max * tick);
            return (
              <g key={tick}>
                <line x1={PAD.left} x2={VB_W - PAD.right} y1={y} y2={y} className="stroke-line" strokeWidth="1" />
                <text x={PAD.left - 8} y={y + 4} textAnchor="end" className="fill-muted" fontSize="11">
                  {formatNumber(Math.round(max * tick))}
                </text>
              </g>
            );
          })}
          {active.map((item) => {
            const path = points
              .map((point, index) => {
                const command = index === 0 ? "M" : "L";
                return `${command}${xAt(index).toFixed(1)} ${yAt(point.values[item.key] ?? 0).toFixed(1)}`;
              })
              .join(" ");
            return (
              <path
                key={item.key}
                d={path}
                fill="none"
                stroke={item.color}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
            );
          })}
          {hover !== null ? (
            <line
              x1={xAt(hover)}
              x2={xAt(hover)}
              y1={PAD.top}
              y2={VB_H - PAD.bottom}
              className="stroke-ink/30"
              strokeDasharray="3 3"
            />
          ) : null}
          {points.map((point, index) =>
            index % labelStep === 0 || index === points.length - 1 ? (
              <text
                key={`${point.label}-${index}`}
                x={xAt(index)}
                y={VB_H - 8}
                textAnchor={index === 0 ? "start" : index === points.length - 1 ? "end" : "middle"}
                className="fill-muted"
                fontSize="11"
              >
                {point.label}
              </text>
            ) : null,
          )}
        </svg>
        {hover !== null ? (
          <div
            className="pointer-events-none absolute top-2 z-10 min-w-40 rounded-xl border border-line bg-surface px-3 py-2 text-xs shadow-sm"
            style={{
              left: `${points.length <= 1 ? 50 : (hover / (points.length - 1)) * 100}%`,
              transform: hover > points.length * 0.65 ? "translateX(-110%)" : "translateX(8px)",
            }}
          >
            <p className="font-medium">{points[hover].label}</p>
            <ul className="mt-1 space-y-1">
              {active.map((item) => (
                <li key={item.key} className="flex items-center gap-2">
                  <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
                  <span className="text-muted">{item.label}</span>
                  <span className="ml-auto font-mono tabular-nums">{formatNumber(points[hover].values[item.key] ?? 0)}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="absolute top-0 left-0 h-px w-px overflow-hidden whitespace-nowrap [clip-path:inset(50%)]">
          <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th>Period</th>
            {series.map((item) => (
              <th key={item.key}>{item.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {points.map((point, index) => (
            <tr key={`${point.label}-${index}`}>
              <td>{point.label}</td>
              {series.map((item) => (
                <td key={item.key}>{point.values[item.key] ?? 0}</td>
              ))}
            </tr>
          ))}
        </tbody>
          </table>
        </div>
      </div>
      <p className="mt-2 text-xs text-muted">{caption}</p>
    </div>
  );
}
