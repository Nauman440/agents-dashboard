"use client";

import { useState } from "react";
import { monthGrid, monthTitle, shiftMonth } from "@/lib/data/content-queue";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const;

function dayHref(dayPath: string, dayQuery: Record<string, string>, day: string): string {
  const params = new URLSearchParams(dayQuery);
  params.set("day", day);
  return `${dayPath}?${params.toString()}`;
}

export function ContentCalendar({
  selectedDay,
  today,
  month,
  counts,
  dayPath = "/content",
  dayQuery = {},
  countNoun = "post",
  hint = "Days with posts show a count. Tap a day to open it.",
}: {
  selectedDay: string;
  today: string;
  month: string;
  counts: Record<string, number>;
  dayPath?: string;
  dayQuery?: Record<string, string>;
  countNoun?: string;
  hint?: string;
}) {
  const [open, setOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(month);
  const cells = monthGrid(visibleMonth);

  return (
    <div className="rounded-2xl border border-line bg-surface p-4">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setVisibleMonth(month);
          setOpen((value) => !value);
        }}
        className="inline-flex min-h-11 items-center rounded-full bg-ink px-5 text-base font-semibold text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
      >
        {open ? "Hide calendar" : "Pick a date"}
      </button>
      {open ? (
        <div className="mt-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <button
              type="button"
              onClick={() => setVisibleMonth((value) => shiftMonth(value, -1))}
              className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
            >
              Previous month
            </button>
            <p className="text-lg font-semibold">{monthTitle(visibleMonth)}</p>
            <button
              type="button"
              onClick={() => setVisibleMonth((value) => shiftMonth(value, 1))}
              className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
            >
              Next month
            </button>
          </div>
          <div className="mt-4 grid grid-cols-7 gap-1 text-center text-sm font-semibold text-muted">
            {WEEKDAYS.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="mt-2 grid grid-cols-7 gap-1">
            {cells.map((day, index) => {
              if (!day) return <span key={`empty-${index}`} />;
              const count = counts[day] ?? 0;
              const selected = day === selectedDay;
              const isToday = day === today;
              return (
                <a
                  key={day}
                  href={dayHref(dayPath, dayQuery, day)}
                  aria-current={selected ? "date" : undefined}
                  aria-label={`${day}${count ? `, ${count} ${count === 1 ? countNoun : `${countNoun}s`}` : `, no ${countNoun}s`}`}
                  className={`flex min-h-12 flex-col items-center justify-center rounded-xl px-1 py-2 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
                    selected ? "bg-ink text-bg" : "bg-bg text-ink hover:border-ink/40"
                  } ${isToday && !selected ? "ring-2 ring-mark" : ""}`}
                >
                  <span>{Number(day.slice(8))}</span>
                  {count > 0 ? (
                    <span className={`mt-1 text-xs ${selected ? "text-bg/80" : "text-muted"}`}>
                      {count} {count === 1 ? countNoun : `${countNoun}s`}
                    </span>
                  ) : (
                    <span className="mt-1 h-4" aria-hidden />
                  )}
                </a>
              );
            })}
          </div>
          <p className="mt-3 text-sm text-muted">{hint}</p>
        </div>
      ) : null}
    </div>
  );
}
