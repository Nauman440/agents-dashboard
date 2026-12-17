export const REPORT_TIME_ZONE = "America/Chicago";
export const OWNER_TIME_ZONE = "Asia/Karachi";

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

export function zonedParts(instant: Date, timeZone = REPORT_TIME_ZONE): ZonedParts {
  const fmt = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const bag: Record<string, string> = {};
  for (const part of fmt.formatToParts(instant)) {
    if (part.type !== "literal") bag[part.type] = part.value;
  }
  let hour = Number(bag.hour);
  if (hour === 24) hour = 0;
  return {
    year: Number(bag.year),
    month: Number(bag.month),
    day: Number(bag.day),
    hour,
    minute: Number(bag.minute),
    second: Number(bag.second),
  };
}

function zoneOffsetMs(timeZone: string, instant: Date): number {
  const parts = zonedParts(instant, timeZone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - instant.getTime();
}

export function zonedDateTime(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  timeZone = REPORT_TIME_ZONE,
): Date {
  const guess = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));
  const first = new Date(guess.getTime() - zoneOffsetMs(timeZone, guess));
  return new Date(guess.getTime() - zoneOffsetMs(timeZone, first));
}

export function startOfZonedDay(instant: Date, timeZone = REPORT_TIME_ZONE): Date {
  const parts = zonedParts(instant, timeZone);
  return zonedDateTime(parts.year, parts.month, parts.day, 0, 0, timeZone);
}

export function addZonedDays(dayStart: Date, days: number, timeZone = REPORT_TIME_ZONE): Date {
  const parts = zonedParts(dayStart, timeZone);
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day + days));
  return zonedDateTime(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
    0,
    0,
    timeZone,
  );
}

export function sameClockDaysAgo(instant: Date, days: number, timeZone = REPORT_TIME_ZONE): Date {
  const parts = zonedParts(instant, timeZone);
  const shifted = new Date(Date.UTC(parts.year, parts.month - 1, parts.day - days));
  return zonedDateTime(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth() + 1,
    shifted.getUTCDate(),
    parts.hour,
    parts.minute,
    timeZone,
  );
}

export function dayKey(instant: Date, timeZone = REPORT_TIME_ZONE): string {
  const parts = zonedParts(instant, timeZone);
  return `${parts.year}-${String(parts.month).padStart(2, "0")}-${String(parts.day).padStart(2, "0")}`;
}

export function weekdayIndex(instant: Date, timeZone = REPORT_TIME_ZONE): number {
  const parts = zonedParts(instant, timeZone);
  return new Date(Date.UTC(parts.year, parts.month - 1, parts.day)).getUTCDay();
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function monthShort(month: number): string {
  return MONTHS[month - 1] ?? "";
}

export function formatHourLabel(hour: number): string {
  const suffix = hour < 12 ? "AM" : "PM";
  const hour12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${hour12} ${suffix}`;
}
