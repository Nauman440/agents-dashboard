import type { RangeKey } from "@/lib/data/types";
import { formatSpan } from "@/lib/format";
import {
  REPORT_TIME_ZONE,
  addZonedDays,
  formatHourLabel,
  monthShort,
  sameClockDaysAgo,
  startOfZonedDay,
  zonedDateTime,
  zonedParts,
} from "@/lib/time";

export interface ResolvedRange {
  key: RangeKey;
  label: string;
  compareLabel: string;
  spanLabel: string;
  bucketUnit: "hour" | "day";
  start: Date;
  end: Date;
  previousStart: Date;
  previousEnd: Date;
}

export function parseRangeKey(value: string | string[] | undefined): RangeKey {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw === "today" || raw === "30d" || raw === "7d") return raw;
  return "7d";
}

export function resolveRange(key: RangeKey, now: Date, timeZone = REPORT_TIME_ZONE): ResolvedRange {
  const todayStart = startOfZonedDay(now, timeZone);
  if (key === "today") {
    const yesterdayStart = addZonedDays(todayStart, -1, timeZone);
    const elapsed = Math.max(0, now.getTime() - todayStart.getTime());
    return {
      key,
      label: "Today",
      compareLabel: "vs yesterday",
      spanLabel: formatSpan(todayStart, now),
      bucketUnit: "hour",
      start: todayStart,
      end: now,
      previousStart: yesterdayStart,
      previousEnd: new Date(yesterdayStart.getTime() + elapsed),
    };
  }

  const days = key === "7d" ? 7 : 30;
  const start = sameClockDaysAgo(now, days, timeZone);
  const previousStart = sameClockDaysAgo(now, days * 2, timeZone);
  return {
    key,
    label: key === "7d" ? "Last 7 days" : "Last 30 days",
    compareLabel: key === "7d" ? "vs prior 7 days" : "vs prior 30 days",
    spanLabel: formatSpan(start, now),
    bucketUnit: "day",
    start,
    end: now,
    previousStart,
    previousEnd: start,
  };
}

export interface Bucket {
  start: Date;
  end: Date;
  label: string;
  iso: string;
}

export function bucketsFor(range: ResolvedRange, now: Date, timeZone = REPORT_TIME_ZONE): Bucket[] {
  if (range.key === "today") {
    const parts = zonedParts(now, timeZone);
    const buckets: Bucket[] = [];
    for (let hour = 0; hour <= parts.hour; hour += 1) {
      const start = zonedDateTime(parts.year, parts.month, parts.day, hour, 0, timeZone);
      const end =
        hour === parts.hour
          ? new Date(now.getTime() + 1)
          : zonedDateTime(parts.year, parts.month, parts.day, hour + 1, 0, timeZone);
      buckets.push({
        start,
        end,
        iso: start.toISOString(),
        label: formatHourLabel(hour),
      });
    }
    return buckets;
  }

  const buckets: Bucket[] = [];
  let cursor = startOfZonedDay(range.start, timeZone);
  const last = startOfZonedDay(now, timeZone);
  if (cursor < range.start) {
    // The first calendar day begins at the window start, not midnight.
  }
  while (cursor.getTime() <= last.getTime()) {
    const next = addZonedDays(cursor, 1, timeZone);
    const parts = zonedParts(cursor, timeZone);
    const start = cursor.getTime() < range.start.getTime() ? range.start : cursor;
    const end = next.getTime() > now.getTime() ? new Date(now.getTime() + 1) : next;
    buckets.push({
      start,
      end,
      iso: `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`,
      label: `${monthShort(parts.month)} ${parts.day}`,
    });
    cursor = next;
  }
  return buckets;
}

export function inWindow(iso: string, start: Date, end: Date, includeEnd: boolean): boolean {
  const time = new Date(iso).getTime();
  if (Number.isNaN(time) || time < start.getTime()) return false;
  return includeEnd ? time <= end.getTime() : time < end.getTime();
}
