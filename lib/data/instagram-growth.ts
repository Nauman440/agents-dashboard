import { parseSheetDate } from "@/lib/data/sheet-aggregate";
import { safeHttpUrl, socialUrl } from "@/lib/data/lead-list";
import { findHeader } from "@/lib/data/sheet-config";
import { dayInWords, mondayOf, monthOf } from "@/lib/data/content-queue";
import { OWNER_TIME_ZONE, REPORT_TIME_ZONE, addZonedDays, dayKey, startOfZonedDay, weekdayIndex, zonedDateTime } from "@/lib/time";

export type InstagramStatus = "commented" | "followed" | "queued" | "skipped" | "other";
export type InstagramAction = "followed" | "liked" | "commented" | "skipped" | "note";
export type InstagramView = "daily" | "weekly";
export type InstagramStatusFilter = "all" | "commented" | "followed" | "queued" | "skipped";

export interface InstagramEvent {
  action: InstagramAction;
  day: string | null;
  timeLabel: string | null;
  sortAt: string | null;
  postUrl: string | null;
  comment: string;
  detail: string;
}

export interface InstagramAccount {
  business: string;
  handle: string;
  city: string;
  state: string;
  website: string | null;
  email: string;
  phone: string;
  profileUrl: string | null;
  status: InstagramStatus;
  statusLabel: string;
  addedDay: string | null;
  actionsText: string;
  notes: string;
  comment: string;
  postUrl: string | null;
  events: InstagramEvent[];
  leftover: string;
}

export interface InstagramStatsPoint {
  day: string;
  followers: number | null;
  following: number | null;
  posts: number | null;
}

export interface InstagramQuery {
  view: InstagramView;
  day: string | null;
  week: string | null;
  status: InstagramStatusFilter;
  state: string;
  q: string;
}

export interface PreparedInstagram {
  query: InstagramQuery;
  day: string;
  week: string;
  today: string;
  yesterday: string;
  thisWeek: string;
  heading: string;
  summary: string;
  emptyMessage: string;
  calendarMonth: string;
  activityCounts: Record<string, number>;
  totals: {
    accounts: number;
    followedTotal: number;
    followedWaitingComment: number;
    commented: number;
    waiting: number;
    skipped: number;
  };
  followersTracked: boolean;
  followersLine: string;
  stats: InstagramStatsPoint[];
  events: Array<InstagramEvent & { business: string; handle: string; profileUrl: string | null; city: string; state: string }>;
  added: InstagramAccount[];
  accounts: InstagramAccount[];
  statusCounts: { status: InstagramStatusFilter; label: string; count: number }[];
  stateCounts: { state: string; count: number }[];
  days: { day: string; label: string; followed: number; commented: number; added: number }[];
  previousDay: string;
  nextDay: string;
  previousWeek: string;
  nextWeek: string;
}

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;
const DEFAULT_SHEET_ID = "1vusIPDQYpJ2U2w38OAMWW9Vak0HoaJLjVeUwTH57aew";

export function instagramSpreadsheetId(env: { INSTAGRAM_SHEETS_ID?: string }): string {
  const raw = env.INSTAGRAM_SHEETS_ID?.trim() ?? "";
  if (!raw) return DEFAULT_SHEET_ID;
  const fromUrl = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const id = fromUrl ? fromUrl[1] : raw;
  return /^[a-zA-Z0-9-_]+$/.test(id) ? id : DEFAULT_SHEET_ID;
}

function cell(row: string[], index: number): string {
  if (index < 0) return "";
  return (row[index] ?? "").trim();
}

function isBlank(row: string[]): boolean {
  return row.every((value) => (value ?? "").trim() === "");
}

function isDayKey(value: string | null | undefined): value is string {
  return Boolean(value && /^\d{4}-\d{2}-\d{2}$/.test(value));
}

function instantForDay(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return zonedDateTime(year ?? 1970, month ?? 1, day ?? 1, 12, 0, OWNER_TIME_ZONE);
}

function shiftDay(key: string, days: number): string {
  return dayKey(addZonedDays(startOfZonedDay(instantForDay(key), OWNER_TIME_ZONE), days, OWNER_TIME_ZONE), OWNER_TIME_ZONE);
}

function dayInSentence(key: string): string {
  return dayInWords(key).replace(",", "");
}

function statusOf(raw: string): { status: InstagramStatus; label: string } {
  const value = raw.trim().toLowerCase();
  if (value.includes("comment")) return { status: "commented", label: "Commented" };
  if (value.includes("follow")) return { status: "followed", label: "Followed, comment still to come" };
  if (value.includes("queue") || value.includes("wait")) return { status: "queued", label: "Waiting for the bot to follow" };
  if (value.includes("skip")) return { status: "skipped", label: "Skipped" };
  if (!value) return { status: "other", label: "Status not set" };
  return { status: "other", label: raw.trim() };
}

function handleOf(raw: string): string {
  const value = raw.trim().replace(/^@/, "");
  return value ? `@${value}` : "";
}

function profileFrom(handle: string, account: string): string | null {
  const source = handle || account;
  if (!source) return null;
  return socialUrl("instagram", source);
}

function splitSegments(text: string): string[] {
  const parts: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index] ?? "";
    if (char === '"') {
      quoted = !quoted;
      current += char;
      continue;
    }
    if (char === ";" && !quoted) {
      if (current.trim()) parts.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function parseClock(raw: string): { hour: number; minute: number } | null {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2]);
  const suffix = match[3]?.toUpperCase();
  if (suffix === "PM" && hour < 12) hour += 12;
  if (suffix === "AM" && hour === 12) hour = 0;
  return { hour, minute };
}

function stampFrom(segment: string): { day: string; timeLabel: string | null; sortAt: string | null } | null {
  const match = segment.match(
    /(\d{4}-\d{2}-\d{2})\s*~?\s*(\d{1,2}:\d{2}(?:\s*-\s*\d{1,2}:\d{2})?\s*(?:AM|PM))?\s*(?:CT|CST|CDT)?/i,
  );
  if (!match?.[1]) return null;
  const day = match[1];
  const timeRaw = match[2]?.replace(/\s+/g, " ").trim() ?? "";
  const start = timeRaw.split("-")[0]?.trim() ?? "";
  const clock = start ? parseClock(start.includes("M") ? start : `${start} ${timeRaw.slice(-2)}`) : null;
  const [year, month, date] = day.split("-").map(Number);
  const sortAt =
    clock && year && month && date
      ? zonedDateTime(year, month, date, clock.hour, clock.minute, REPORT_TIME_ZONE).toISOString()
      : parseSheetDate(day, REPORT_TIME_ZONE)?.toISOString() ?? null;
  return { day, timeLabel: timeRaw ? `${timeRaw} CT` : null, sortAt };
}

function actionsIn(segment: string): InstagramAction[] {
  const value = segment.toLowerCase();
  if (!/\d{4}-\d{2}-\d{2}/.test(value)) return [];
  const found: InstagramAction[] = [];
  if (/\bnot followed\b|\bskipped\b/.test(value)) found.push("skipped");
  else if (/\bfollowed\b/.test(value)) found.push("followed");
  if (/\bliked\b/.test(value)) found.push("liked");
  if (/\bcommented\b/.test(value)) found.push("commented");
  return found;
}

function postUrlFrom(segment: string): string | null {
  if (!/\bpost\b/i.test(segment) && !/instagram\.com\/(?:p|reel)\//i.test(segment)) return null;
  const match = segment.match(/https?:\/\/[^\s)]+/i);
  const url = match ? safeHttpUrl(match[0]) : null;
  if (!url) return null;
  const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  return host === "instagram.com" || host.endsWith(".instagram.com") ? url : null;
}

function commentFrom(segment: string): string | null {
  const match = segment.match(/^comment:\s*"([\s\S]*)"\s*$/i) ?? segment.match(/^comment:\s*([\s\S]+)$/i);
  return match?.[1]?.trim() || null;
}

export function parseInstagramActions(text: string): { events: InstagramEvent[]; leftover: string } {
  const events: InstagramEvent[] = [];
  const leftover: string[] = [];
  let pending: InstagramEvent[] = [];
  const flushPending = () => {
    events.push(...pending);
    pending = [];
  };
  for (const segment of splitSegments(text)) {
    const comment = commentFrom(segment);
    if (comment) {
      const target = [...pending].reverse().find((event) => event.action === "commented") ?? pending.at(-1);
      if (target) target.comment = comment;
      else leftover.push(segment);
      continue;
    }
    const postUrl = postUrlFrom(segment);
    if (postUrl && (/^post\b/i.test(segment) || pending.some((event) => event.action === "commented" || event.action === "liked"))) {
      for (const event of pending) {
        if ((event.action === "commented" || event.action === "liked") && !event.postUrl) event.postUrl = postUrl;
      }
      continue;
    }
    const actions = actionsIn(segment);
    const stamp = stampFrom(segment);
    if (actions.length > 0 && stamp) {
      flushPending();
      pending = actions.map((action) => ({
        action,
        day: stamp.day,
        timeLabel: stamp.timeLabel,
        sortAt: stamp.sortAt,
        postUrl: null,
        comment: "",
        detail: segment,
      }));
      continue;
    }
    leftover.push(segment);
  }
  flushPending();
  return { events, leftover: leftover.join("; ") };
}

export function eventSentence(event: InstagramEvent, business: string): string {
  const name = business || "an account";
  if (event.action === "followed") return `Followed ${name}.`;
  if (event.action === "liked") return `Liked a post by ${name}.`;
  if (event.action === "commented") {
    return event.comment ? `Commented on a post by ${name}: "${event.comment}"` : `Commented on a post by ${name}.`;
  }
  if (event.action === "skipped") return `Skipped ${name}. The profile could not be opened.`;
  return event.detail;
}

function countByDay(accounts: InstagramAccount[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const account of accounts) {
    if (account.addedDay) counts[account.addedDay] = (counts[account.addedDay] ?? 0) + 1;
    for (const event of account.events) {
      if (!event.day) continue;
      counts[event.day] = (counts[event.day] ?? 0) + 1;
    }
  }
  return counts;
}

export function extractInstagramAccounts(values: string[][]): InstagramAccount[] {
  const headers = values[0] ?? [];
  const businessIdx = findHeader(headers, ["Business name"]);
  const emailIdx = findHeader(headers, ["Email"]);
  const phoneIdx = findHeader(headers, ["Phone"]);
  const websiteIdx = findHeader(headers, ["Website"]);
  const cityIdx = findHeader(headers, ["City"]);
  const stateIdx = findHeader(headers, ["State"]);
  const accountIdx = findHeader(headers, ["Instagram account"]);
  const handleIdx = findHeader(headers, ["Instagram handle"]);
  const statusIdx = findHeader(headers, ["Instagram status"]);
  const addedIdx = findHeader(headers, ["Date added to Instagram list"]);
  const actionsIdx = findHeader(headers, ["Instagram actions"]);
  const notesIdx = findHeader(headers, ["Instagram notes"]);
  const accounts: InstagramAccount[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const handle = handleOf(cell(row, handleIdx) || cell(row, accountIdx));
    const parsed = parseInstagramActions(cell(row, actionsIdx));
    const commentEvent = [...parsed.events].reverse().find((event) => event.action === "commented");
    const status = statusOf(cell(row, statusIdx));
    const added = parseSheetDate(cell(row, addedIdx), REPORT_TIME_ZONE);
    accounts.push({
      business: cell(row, businessIdx),
      handle,
      city: cell(row, cityIdx),
      state: cell(row, stateIdx).toUpperCase(),
      website: safeHttpUrl(cell(row, websiteIdx)),
      email: cell(row, emailIdx),
      phone: cell(row, phoneIdx),
      profileUrl: profileFrom(handle, cell(row, accountIdx)),
      status: status.status,
      statusLabel: status.label,
      addedDay: added ? dayKey(added, REPORT_TIME_ZONE) : null,
      actionsText: cell(row, actionsIdx),
      notes: cell(row, notesIdx),
      comment: commentEvent?.comment ?? "",
      postUrl: commentEvent?.postUrl ?? parsed.events.find((event) => event.postUrl)?.postUrl ?? null,
      events: parsed.events,
      leftover: parsed.leftover,
    });
  }
  return accounts;
}

export function extractInstagramStats(values: string[][]): InstagramStatsPoint[] {
  const headers = values[0] ?? [];
  const dateIdx = findHeader(headers, ["Date"]);
  const followersIdx = findHeader(headers, ["Followers", "Follower"]);
  const followingIdx = findHeader(headers, ["Following"]);
  const postsIdx = findHeader(headers, ["Posts", "Post"]);
  if (dateIdx < 0 || (followersIdx < 0 && followingIdx < 0 && postsIdx < 0)) return [];
  const points: InstagramStatsPoint[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const parsed = parseSheetDate(cell(row, dateIdx), REPORT_TIME_ZONE);
    if (!parsed) continue;
    const number = (index: number) => {
      const raw = cell(row, index).replace(/,/g, "");
      if (!raw) return null;
      const value = Number(raw);
      return Number.isFinite(value) ? value : null;
    };
    points.push({
      day: dayKey(parsed, REPORT_TIME_ZONE),
      followers: number(followersIdx),
      following: number(followingIdx),
      posts: number(postsIdx),
    });
  }
  return points.sort((a, b) => a.day.localeCompare(b.day));
}

export function parseInstagramQuery(input: {
  view?: string;
  day?: string;
  week?: string;
  status?: string;
  state?: string;
  q?: string;
}): InstagramQuery {
  const status: InstagramStatusFilter =
    input.status === "commented" || input.status === "followed" || input.status === "queued" || input.status === "skipped"
      ? input.status
      : "all";
  const state = input.state === "FL" || input.state === "TX" ? input.state : "";
  return {
    view: input.view === "weekly" ? "weekly" : "daily",
    day: isDayKey(input.day) ? input.day : null,
    week: isDayKey(input.week) ? mondayOf(input.week) : null,
    status,
    state,
    q: (input.q ?? "").trim().slice(0, 80),
  };
}

export function instagramHref(query: InstagramQuery, patch: Partial<InstagramQuery> = {}): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.view === "weekly") params.set("view", "weekly");
  if (next.view === "weekly" && next.week) params.set("week", next.week);
  if (next.view !== "weekly" && next.day) params.set("day", next.day);
  if (next.status !== "all") params.set("status", next.status);
  if (next.state) params.set("state", next.state);
  if (next.q) params.set("q", next.q);
  const search = params.toString();
  return search ? `/instagram?${search}` : "/instagram";
}

function inWeek(day: string, monday: string): boolean {
  return day >= monday && day <= shiftDay(monday, 6);
}

function joinClauses(parts: string[]): string {
  if (parts.length === 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function summaryFor(
  view: InstagramView,
  day: string,
  week: string,
  today: string,
  events: InstagramEvent[],
  addedCount: number,
): string {
  const followed = events.filter((event) => event.action === "followed").length;
  const liked = events.filter((event) => event.action === "liked").length;
  const commented = events.filter((event) => event.action === "commented").length;
  const skipped = events.filter((event) => event.action === "skipped").length;
  if (followed + liked + commented + skipped + addedCount === 0) {
    if (view === "weekly") return "The Instagram bot did nothing this week.";
    return day === today ? "Nothing logged for today yet" : "The Instagram bot did nothing on this day";
  }
  const parts: string[] = [];
  if (followed) parts.push(`followed ${followed} new HVAC ${followed === 1 ? "company" : "companies"}`);
  if (liked && commented && liked === commented) {
    parts.push(`liked and commented on ${commented} ${commented === 1 ? "post" : "posts"}`);
  } else {
    if (liked) parts.push(`liked ${liked} ${liked === 1 ? "post" : "posts"}`);
    if (commented) parts.push(`commented on ${commented} ${commented === 1 ? "post" : "posts"}`);
  }
  if (addedCount) parts.push(`added ${addedCount} new ${addedCount === 1 ? "company" : "companies"} to its list`);
  const lead = view === "weekly" ? `In the week of ${dayInWords(week).replace(",", "")}` : `On ${dayInSentence(day)}`;
  const sentences = parts.length ? [`${lead}, the Instagram bot ${joinClauses(parts)}.`] : [];
  if (skipped === 1) sentences.push("1 account was skipped because its profile was unavailable.");
  if (skipped > 1) sentences.push(`${skipped} accounts were skipped because their profiles were unavailable.`);
  return sentences.join(" ");
}

export function prepareInstagram(
  data: { accounts: InstagramAccount[]; stats: InstagramStatsPoint[] },
  query: InstagramQuery,
  now = new Date(),
): PreparedInstagram {
  const today = dayKey(now, OWNER_TIME_ZONE);
  const yesterday = shiftDay(today, -1);
  const thisWeek = mondayOf(today);
  const day = query.day ?? today;
  const week = query.week ?? mondayOf(day);
  const inScope = (value: string | null) =>
    Boolean(value && (query.view === "weekly" ? inWeek(value, week) : value === day));
  const events = data.accounts
    .flatMap((account) =>
      account.events
        .filter((event) => inScope(event.day))
        .map((event) => ({
          ...event,
          business: account.business,
          handle: account.handle,
          profileUrl: account.profileUrl,
          city: account.city,
          state: account.state,
        })),
    )
    .sort((a, b) => (a.sortAt ?? "").localeCompare(b.sortAt ?? "") || a.business.localeCompare(b.business));
  const added = data.accounts.filter((account) => inScope(account.addedDay));
  const accounts = data.accounts.filter((account) => {
    if (query.status !== "all" && account.status !== query.status) return false;
    if (query.state && account.state !== query.state) return false;
    if (query.q && !account.business.toLowerCase().includes(query.q.toLowerCase())) return false;
    return true;
  });
  const latest = data.stats.at(-1);
  return {
    query: { ...query, day, week },
    day,
    week,
    today,
    yesterday,
    thisWeek,
    heading: query.view === "weekly" ? `Week of ${dayInWords(week).replace(/^[^,]+, /, "")}` : dayInWords(day),
    summary: summaryFor(query.view, day, week, today, events, added.length),
    emptyMessage:
      query.view === "weekly"
        ? "The Instagram bot did nothing this week."
        : day === today
          ? "Nothing logged for today yet"
          : "The Instagram bot did nothing on this day",
    calendarMonth: monthOf(day),
    activityCounts: countByDay(data.accounts),
    totals: {
      accounts: data.accounts.length,
      followedTotal: data.accounts.filter((account) => account.status === "followed" || account.status === "commented").length,
      followedWaitingComment: data.accounts.filter((account) => account.status === "followed").length,
      commented: data.accounts.filter((account) => account.status === "commented").length,
      waiting: data.accounts.filter((account) => account.status === "queued").length,
      skipped: data.accounts.filter((account) => account.status === "skipped").length,
    },
    followersTracked: data.stats.length > 0,
    followersLine: latest?.followers != null ? `${latest.followers} followers` : "Not tracked yet",
    stats: data.stats,
    events,
    added,
    accounts,
    statusCounts: [
      { status: "all", label: "All", count: data.accounts.length },
      { status: "commented", label: "Commented", count: data.accounts.filter((account) => account.status === "commented").length },
      { status: "followed", label: "Followed, comment still to come", count: data.accounts.filter((account) => account.status === "followed").length },
      { status: "queued", label: "Waiting for the bot to follow", count: data.accounts.filter((account) => account.status === "queued").length },
      { status: "skipped", label: "Skipped", count: data.accounts.filter((account) => account.status === "skipped").length },
    ],
    stateCounts: [
      { state: "", count: data.accounts.length },
      { state: "FL", count: data.accounts.filter((account) => account.state === "FL").length },
      { state: "TX", count: data.accounts.filter((account) => account.state === "TX").length },
    ],
    days: Array.from({ length: 7 }, (_, index) => {
      const key = shiftDay(week, index);
      const dayEvents = data.accounts.flatMap((account) => account.events.filter((event) => event.day === key));
      return {
        day: key,
        label: WEEKDAYS[weekdayIndex(instantForDay(key), OWNER_TIME_ZONE)] ?? "",
        followed: dayEvents.filter((event) => event.action === "followed").length,
        commented: dayEvents.filter((event) => event.action === "commented").length,
        added: data.accounts.filter((account) => account.addedDay === key).length,
      };
    }),
    previousDay: shiftDay(day, -1),
    nextDay: shiftDay(day, 1),
    previousWeek: shiftDay(week, -7),
    nextWeek: shiftDay(week, 7),
  };
}
