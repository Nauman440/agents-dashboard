import { parseSheetDate } from "@/lib/data/sheet-aggregate";
import { safeHttpUrl } from "@/lib/data/lead-list";
import { findHeader } from "@/lib/data/sheet-config";
import { dayInWords, mondayOf, monthOf } from "@/lib/data/content-queue";
import { OWNER_TIME_ZONE, REPORT_TIME_ZONE, addZonedDays, dayKey, startOfZonedDay, weekdayIndex, zonedDateTime } from "@/lib/time";

export type LinkedInView = "daily" | "weekly";
export type LinkedInIndustry = "all" | "hvac" | "dental";
export type LinkedInStatus = "sent" | "hold" | "connected" | "accepted" | "other";

export interface LinkedInPerson {
  name: string;
  title: string;
  business: string;
  industry: string;
  town: string;
  state: string;
  profileUrl: string | null;
  notes: string;
  connectionNote: string;
  status: LinkedInStatus;
  statusLabel: string;
  statusHelp: string;
  sentDay: string | null;
  sentLabel: string | null;
  acceptedDay: string | null;
}

export interface LinkedInComment {
  author: string;
  business: string;
  industry: string;
  place: string;
  postUrl: string | null;
  summary: string;
  comment: string;
  postedDay: string | null;
  postedLabel: string | null;
}

export interface LinkedInDayLog {
  day: string;
  hvacRequests: number | null;
  dentalRequests: number | null;
  commentsPosted: number | null;
  acceptances: number | null;
  replies: number | null;
  followers: number | null;
  connections: number | null;
}

export interface LinkedInQuery {
  view: LinkedInView;
  day: string | null;
  week: string | null;
  industry: LinkedInIndustry;
  status: LinkedInStatus | "pending" | "sent" | "all";
  q: string;
}

export interface PreparedLinkedIn {
  query: LinkedInQuery;
  day: string;
  week: string;
  today: string;
  yesterday: string;
  heading: string;
  summary: string;
  emptyMessage: string;
  calendarMonth: string;
  activityCounts: Record<string, number>;
  requests: LinkedInPerson[];
  comments: LinkedInComment[];
  accepted: LinkedInPerson[];
  followersLine: string | null;
  totals: {
    people: number;
    sentWaiting: number;
    accepted: number;
    hold: number;
    connected: number;
    comments: number;
    hvac: number;
    dental: number;
  };
  people: LinkedInPerson[];
  statusCounts: { status: LinkedInQuery["status"]; label: string; count: number }[];
  emptyPeopleMessage: string;
  industryCounts: { industry: LinkedInIndustry; label: string; count: number }[];
  days: { day: string; label: string; requests: number; comments: number }[];
  previousDay: string;
  nextDay: string;
  previousWeek: string;
  nextWeek: string;
}

const DEFAULT_SHEET_ID = "1-Y8LBBl9-j2nmtJ01CBLfvG18uyIjjl1mulOVpU84h0";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export function linkedInSpreadsheetId(env: { LINKEDIN_SHEETS_ID?: string }): string {
  const raw = env.LINKEDIN_SHEETS_ID?.trim() ?? "";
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

function numberOrNull(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

export function centralDay(stamp: string, fallback: string): { day: string | null; label: string | null } {
  const match = stamp.match(/(\d{4}-\d{2}-\d{2})(?:\s+(\d{1,2}:\d{2}\s*(?:AM|PM)))?\s*CT/i) ?? stamp.match(/^(\d{4}-\d{2}-\d{2})/);
  if (match?.[1]) {
    return { day: match[1], label: match[2] ? `${match[2].replace(/\s+/g, " ")} CT` : null };
  }
  const parsed = parseSheetDate(fallback, REPORT_TIME_ZONE);
  return { day: parsed ? dayKey(parsed, REPORT_TIME_ZONE) : null, label: null };
}

function statusOf(raw: string): { status: LinkedInStatus; label: string; help: string } {
  const value = raw.trim().toLowerCase();
  if (value === "sent" || value.startsWith("sent")) {
    return { status: "sent", label: "Request sent, waiting", help: "A connection request was sent and has not been accepted yet." };
  }
  if (value.includes("hold")) {
    return { status: "hold", label: "On hold", help: "On hold until the owner is confirmed." };
  }
  if (value.includes("already connected") || value === "connected") {
    return { status: "connected", label: "Already connected", help: "Already connected on LinkedIn, so no request was sent." };
  }
  if (value.includes("accept")) {
    return { status: "accepted", label: "Accepted", help: "This person accepted the connection request." };
  }
  if (!value) return { status: "other", label: "Status not set", help: "The sheet does not say where this person stands." };
  return { status: "other", label: raw.trim(), help: "This status is shown as written in the sheet." };
}

export function isAcceptedRequest(person: Pick<LinkedInPerson, "status" | "acceptedDay">): boolean {
  return person.status === "accepted" || Boolean(person.acceptedDay);
}

export function isPendingRequest(person: Pick<LinkedInPerson, "status" | "acceptedDay">): boolean {
  return person.status === "sent" && !person.acceptedDay;
}

export function isSentRequest(person: Pick<LinkedInPerson, "status" | "acceptedDay">): boolean {
  return isPendingRequest(person) || isAcceptedRequest(person);
}

function industryOf(raw: string): string {
  const value = raw.trim().toLowerCase();
  if (value.includes("hvac")) return "HVAC";
  if (value.includes("dental") || value.includes("dentist")) return "Dental";
  return raw.trim();
}

export function extractLinkedInPeople(values: string[][]): LinkedInPerson[] {
  const headers = values[0] ?? [];
  const addedIdx = findHeader(headers, ["Date added"]);
  const industryIdx = findHeader(headers, ["Industry"]);
  const nameIdx = findHeader(headers, ["Name"]);
  const titleIdx = findHeader(headers, ["Title"]);
  const businessIdx = findHeader(headers, ["Business"]);
  const townIdx = findHeader(headers, ["Town"]);
  const stateIdx = findHeader(headers, ["State"]);
  const urlIdx = findHeader(headers, ["LinkedIn URL"]);
  const notesIdx = findHeader(headers, ["Opportunity notes (observed, with source)", "Opportunity notes"]);
  const noteIdx = findHeader(headers, ["Connection note (draft)", "Connection note"]);
  const statusIdx = findHeader(headers, ["Status"]);
  const sentIdx = findHeader(headers, ["Sent at"]);
  const acceptedIdx = findHeader(headers, ["Accepted at"]);
  const people: LinkedInPerson[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const status = statusOf(cell(row, statusIdx));
    const sent = centralDay(cell(row, sentIdx), cell(row, addedIdx));
    const accepted = centralDay(cell(row, acceptedIdx), "");
    people.push({
      name: cell(row, nameIdx),
      title: cell(row, titleIdx),
      business: cell(row, businessIdx),
      industry: industryOf(cell(row, industryIdx)),
      town: cell(row, townIdx),
      state: cell(row, stateIdx).toUpperCase(),
      profileUrl: safeHttpUrl(cell(row, urlIdx)),
      notes: cell(row, notesIdx),
      connectionNote: cell(row, noteIdx),
      status: status.status,
      statusLabel: status.label,
      statusHelp: status.help,
      sentDay: cell(row, sentIdx) ? sent.day : null,
      sentLabel: sent.label,
      acceptedDay: cell(row, acceptedIdx) ? accepted.day : null,
    });
  }
  return people;
}

export function extractLinkedInComments(values: string[][]): LinkedInComment[] {
  const headers = values[0] ?? [];
  const dateIdx = findHeader(headers, ["Date"]);
  const industryIdx = findHeader(headers, ["Industry"]);
  const authorIdx = findHeader(headers, ["Post author"]);
  const businessIdx = findHeader(headers, ["Author title/business"]);
  const placeIdx = findHeader(headers, ["Town/State"]);
  const urlIdx = findHeader(headers, ["Post URL"]);
  const summaryIdx = findHeader(headers, ["Post summary"]);
  const commentIdx = findHeader(headers, ["Draft comment"]);
  const postedIdx = findHeader(headers, ["Posted at"]);
  const comments: LinkedInComment[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const posted = centralDay(cell(row, postedIdx), cell(row, dateIdx));
    comments.push({
      author: cell(row, authorIdx),
      business: cell(row, businessIdx),
      industry: industryOf(cell(row, industryIdx)),
      place: cell(row, placeIdx),
      postUrl: safeHttpUrl(cell(row, urlIdx)),
      summary: cell(row, summaryIdx),
      comment: cell(row, commentIdx),
      postedDay: posted.day,
      postedLabel: posted.label,
    });
  }
  return comments;
}

export function extractLinkedInLog(values: string[][]): LinkedInDayLog[] {
  const headers = values[0] ?? [];
  const dateIdx = findHeader(headers, ["Date"]);
  const hvacIdx = findHeader(headers, ["HVAC requests sent"]);
  const dentalIdx = findHeader(headers, ["Dental requests sent"]);
  const commentsIdx = findHeader(headers, ["Comments posted"]);
  const acceptIdx = findHeader(headers, ["Acceptances"]);
  const repliesIdx = findHeader(headers, ["Replies"]);
  const followersIdx = findHeader(headers, ["Followers"]);
  const connectionsIdx = findHeader(headers, ["Connections"]);
  const rows: LinkedInDayLog[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const parsed = parseSheetDate(cell(row, dateIdx), REPORT_TIME_ZONE);
    if (!parsed) continue;
    rows.push({
      day: dayKey(parsed, REPORT_TIME_ZONE),
      hvacRequests: numberOrNull(cell(row, hvacIdx)),
      dentalRequests: numberOrNull(cell(row, dentalIdx)),
      commentsPosted: numberOrNull(cell(row, commentsIdx)),
      acceptances: numberOrNull(cell(row, acceptIdx)),
      replies: numberOrNull(cell(row, repliesIdx)),
      followers: numberOrNull(cell(row, followersIdx)),
      connections: numberOrNull(cell(row, connectionsIdx)),
    });
  }
  return rows;
}

export function parseLinkedInQuery(input: {
  view?: string;
  day?: string;
  week?: string;
  industry?: string;
  status?: string;
  q?: string;
}): LinkedInQuery {
  const status: LinkedInQuery["status"] =
    input.status === "total-sent" || input.status === "sent"
      ? "sent"
      : input.status === "pending" || input.status === "hold" || input.status === "connected" || input.status === "accepted"
        ? input.status
        : "all";
  return {
    view: input.view === "weekly" ? "weekly" : "daily",
    day: isDayKey(input.day) ? input.day : null,
    week: isDayKey(input.week) ? mondayOf(input.week) : null,
    industry: input.industry === "hvac" || input.industry === "dental" ? input.industry : "all",
    status,
    q: (input.q ?? "").trim().slice(0, 80),
  };
}

export function linkedInHref(query: LinkedInQuery, patch: Partial<LinkedInQuery> = {}): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.view === "weekly") params.set("view", "weekly");
  if (next.view === "weekly" && next.week) params.set("week", next.week);
  if (next.view !== "weekly" && next.day) params.set("day", next.day);
  if (next.industry !== "all") params.set("industry", next.industry);
  if (next.status !== "all") params.set("status", next.status);
  if (next.q) params.set("q", next.q);
  const search = params.toString();
  return search ? `/linkedin?${search}` : "/linkedin";
}

function inWeek(day: string, monday: string): boolean {
  return day >= monday && day <= shiftDay(monday, 6);
}

function joinClauses(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function summaryFor(
  view: LinkedInView,
  day: string,
  week: string,
  today: string,
  requests: LinkedInPerson[],
  comments: LinkedInComment[],
  accepted: LinkedInPerson[],
  replies: number,
  logPresent: boolean,
): string {
  if (requests.length + comments.length + accepted.length + replies === 0) {
    if (logPresent) {
      const lead = view === "weekly" ? `In the week of ${dayInWords(week).replace(",", "")}` : `On ${dayInSentence(day)}`;
      return `${lead}, the LinkedIn bot sent no connection requests and posted no comments. No one accepted a request or replied.`;
    }
    if (view === "weekly") return "Nothing logged this week yet";
    return day === today ? "Nothing logged for today yet" : "Nothing logged for this day";
  }
  const hvac = requests.filter((person) => person.industry === "HVAC").length;
  const dental = requests.filter((person) => person.industry === "Dental").length;
  const parts: string[] = [];
  if (requests.length) {
    const split =
      hvac || dental
        ? ` (${hvac} to HVAC ${hvac === 1 ? "owner" : "owners"}, ${dental} to ${dental === 1 ? "dentist" : "dentists"})`
        : "";
    parts.push(`sent ${requests.length} connection ${requests.length === 1 ? "request" : "requests"}${split}`);
  }
  if (comments.length) parts.push(`posted ${comments.length} ${comments.length === 1 ? "comment" : "comments"}`);
  const lead = view === "weekly" ? `In the week of ${dayInWords(week).replace(",", "")}` : `On ${dayInSentence(day)}`;
  const first = parts.length ? `${lead}, the LinkedIn bot ${joinClauses(parts)}.` : `${lead}, the LinkedIn bot sent no connection requests and posted no comments.`;
  const outcome =
    accepted.length === 0 && replies === 0
      ? "No one accepted a request or replied."
      : `${accepted.length} accepted and ${replies} ${replies === 1 ? "reply" : "replies"}.`;
  return `${first} ${outcome}`;
}

export function prepareLinkedIn(
  data: { people: LinkedInPerson[]; comments: LinkedInComment[]; log: LinkedInDayLog[] },
  query: LinkedInQuery,
  now = new Date(),
): PreparedLinkedIn {
  const today = dayKey(now, OWNER_TIME_ZONE);
  const yesterday = shiftDay(today, -1);
  const day = query.day ?? today;
  const week = query.week ?? mondayOf(day);
  const inScope = (value: string | null) => Boolean(value && (query.view === "weekly" ? inWeek(value, week) : value === day));
  const requests = data.people.filter((person) => inScope(person.sentDay));
  const comments = data.comments.filter((comment) => inScope(comment.postedDay));
  const accepted = data.people.filter((person) => inScope(person.acceptedDay));
  const logRows = data.log.filter((row) => inScope(row.day));
  const replies = logRows.reduce((sum, row) => sum + (row.replies ?? 0), 0);
  const dayLog = query.view === "daily" ? data.log.find((row) => row.day === day) : undefined;
  const activityCounts: Record<string, number> = {};
  for (const person of data.people) {
    if (person.sentDay) activityCounts[person.sentDay] = (activityCounts[person.sentDay] ?? 0) + 1;
    if (person.acceptedDay) activityCounts[person.acceptedDay] = (activityCounts[person.acceptedDay] ?? 0) + 1;
  }
  for (const comment of data.comments) {
    if (comment.postedDay) activityCounts[comment.postedDay] = (activityCounts[comment.postedDay] ?? 0) + 1;
  }
  const people = data.people.filter((person) => {
    if (query.industry === "hvac" && person.industry !== "HVAC") return false;
    if (query.industry === "dental" && person.industry !== "Dental") return false;
    if (query.status === "pending" && !isPendingRequest(person)) return false;
    if (query.status === "accepted" && !isAcceptedRequest(person)) return false;
    if (query.status === "sent" && !isSentRequest(person)) return false;
    if (query.status !== "all" && query.status !== "pending" && query.status !== "accepted" && query.status !== "sent" && person.status !== query.status) return false;
    if (query.q && !`${person.name} ${person.business}`.toLowerCase().includes(query.q.toLowerCase())) return false;
    return true;
  });
  return {
    query: { ...query, day, week },
    day,
    week,
    today,
    yesterday,
    heading: query.view === "weekly" ? `Week of ${dayInWords(week).replace(/^[^,]+, /, "")}` : dayInWords(day),
    summary: summaryFor(query.view, day, week, today, requests, comments, accepted, replies, logRows.length > 0),
    emptyMessage: query.view === "weekly" ? "Nothing logged this week yet" : day === today ? "Nothing logged for today yet" : "Nothing logged for this day",
    calendarMonth: monthOf(day),
    activityCounts,
    requests,
    comments,
    accepted,
    followersLine:
      dayLog && (dayLog.followers !== null || dayLog.connections !== null)
        ? `${dayLog.followers ?? "—"} followers and ${dayLog.connections ?? "—"} connections`
        : null,
    totals: {
      people: data.people.length,
      sentWaiting: data.people.filter((person) => person.status === "sent").length,
      accepted: data.people.filter((person) => person.status === "accepted" || person.acceptedDay).length,
      hold: data.people.filter((person) => person.status === "hold").length,
      connected: data.people.filter((person) => person.status === "connected").length,
      comments: data.comments.length,
      hvac: data.people.filter((person) => person.industry === "HVAC").length,
      dental: data.people.filter((person) => person.industry === "Dental").length,
    },
    people,
    emptyPeopleMessage:
      query.status === "accepted" && data.people.every((person) => !isAcceptedRequest(person))
        ? "No one has accepted a connection request yet"
        : "No people match this search.",
    statusCounts: [
      { status: "all", label: "All", count: data.people.length },
      { status: "sent", label: "Total sent requests", count: data.people.filter((person) => isSentRequest(person)).length },
      { status: "pending", label: "Pending requests", count: data.people.filter((person) => isPendingRequest(person)).length },
      { status: "accepted", label: "Accepted requests", count: data.people.filter((person) => isAcceptedRequest(person)).length },
      { status: "hold", label: "On hold", count: data.people.filter((person) => person.status === "hold").length },
      { status: "connected", label: "Already connected", count: data.people.filter((person) => person.status === "connected").length },
    ],
    industryCounts: [
      { industry: "all", label: "All", count: data.people.length },
      { industry: "hvac", label: "HVAC", count: data.people.filter((person) => person.industry === "HVAC").length },
      { industry: "dental", label: "Dental", count: data.people.filter((person) => person.industry === "Dental").length },
    ],
    days: Array.from({ length: 7 }, (_, index) => {
      const key = shiftDay(week, index);
      return {
        day: key,
        label: WEEKDAYS[weekdayIndex(instantForDay(key), OWNER_TIME_ZONE)] ?? "",
        requests: data.people.filter((person) => person.sentDay === key).length,
        comments: data.comments.filter((comment) => comment.postedDay === key).length,
      };
    }),
    previousDay: shiftDay(day, -1),
    nextDay: shiftDay(day, 1),
    previousWeek: shiftDay(week, -7),
    nextWeek: shiftDay(week, 7),
  };
}
