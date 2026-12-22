import { parseSheetDate } from "@/lib/data/sheet-aggregate";
import { safeHttpUrl } from "@/lib/data/lead-list";
import { findHeader } from "@/lib/data/sheet-config";
import { OWNER_TIME_ZONE, addZonedDays, dayKey, startOfZonedDay, weekdayIndex, zonedDateTime, zonedParts } from "@/lib/time";

export type ContentPlatform = "linkedin" | "instagram" | "other";
export type ContentStatus = "posted" | "approved" | "waiting" | "draft";
export type ContentView = "daily" | "weekly";

export interface ContentEngagement {
  likes: number | null;
  comments: number | null;
  shares: number | null;
  views: number | null;
  impressions: number | null;
  engagement: number | null;
}

export interface ContentPost {
  dateKey: string | null;
  platform: ContentPlatform;
  platformLabel: string;
  account: string;
  postType: string;
  body: string;
  caption: string;
  hashtags: string;
  imageName: string;
  imageUrl: string | null;
  postUrl: string | null;
  status: ContentStatus;
  statusLabel: string;
  engagement: ContentEngagement;
}

export interface ContentQuery {
  view: ContentView;
  day: string | null;
  week: string | null;
}

export interface DayCount {
  day: string;
  label: string;
  total: number;
  linkedin: number;
  instagram: number;
}

export interface PreparedContent {
  query: ContentQuery;
  day: string;
  week: string;
  today: string;
  thisWeek: string;
  heading: string;
  summary: string;
  emptyMessage: string;
  engagementTracked: boolean;
  engagementLine: string;
  totalPosts: number;
  shown: ContentPost[];
  undated: ContentPost[];
  counts: {
    posts: number;
    linkedin: number;
    instagram: number;
    posted: number;
    waiting: number;
  };
  days: DayCount[];
  postCounts: Record<string, number>;
  calendarMonth: string;
  activity: string[];
  previousDay: string;
  nextDay: string;
  previousWeek: string;
  nextWeek: string;
  asOf: string;
}

const ENGAGEMENT_FIELDS = [
  ["likes", ["Likes", "Like"]],
  ["comments", ["Comments", "Comment"]],
  ["shares", ["Shares", "Share"]],
  ["views", ["Views", "View"]],
  ["impressions", ["Impressions", "Impression"]],
  ["engagement", ["Engagement"]],
] as const;

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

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

export function mondayOf(key: string): string {
  const weekday = weekdayIndex(instantForDay(key), OWNER_TIME_ZONE);
  const back = weekday === 0 ? 6 : weekday - 1;
  return shiftDay(key, -back);
}

const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

export function dayInWords(key: string): string {
  const parts = zonedParts(instantForDay(key), OWNER_TIME_ZONE);
  const weekday = WEEKDAY_NAMES[weekdayIndex(instantForDay(key), OWNER_TIME_ZONE)] ?? "";
  return `${weekday}, ${parts.day} ${MONTH_NAMES[parts.month - 1] ?? ""}`;
}

function dayInSentence(key: string): string {
  return dayInWords(key).replace(",", "");
}

function monthDay(key: string): string {
  const parts = zonedParts(instantForDay(key), OWNER_TIME_ZONE);
  return `${parts.day} ${MONTH_NAMES[parts.month - 1] ?? ""}`;
}

function weekInWords(monday: string): string {
  const sunday = shiftDay(monday, 6);
  const start = zonedParts(instantForDay(monday), OWNER_TIME_ZONE);
  const end = zonedParts(instantForDay(sunday), OWNER_TIME_ZONE);
  if (start.month === end.month) return `${start.day} to ${monthDay(sunday)}`;
  return `${monthDay(monday)} to ${monthDay(sunday)}`;
}

export function postedUrlFromNotes(notes: string): string | null {
  const matches = notes.match(/https?:\/\/[^\s<>]+/gi) ?? [];
  for (const raw of matches) {
    const url = safeHttpUrl(raw);
    if (!url) continue;
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (host === "linkedin.com" || host.endsWith(".linkedin.com") || host === "instagram.com" || host.endsWith(".instagram.com")) {
      return url;
    }
  }
  return null;
}

export function imageFromCell(raw: string): { name: string; url: string | null } {
  const match = raw.match(/https?:\/\/[^\s<>]+/i);
  const url = match ? safeHttpUrl(match[0]) : null;
  if (!url || !match || match.index === undefined) return { name: raw.trim(), url: null };
  const name = raw.slice(0, match.index).replace(/[—–-]+\s*$/, "").trim();
  return { name, url };
}

function platformOf(raw: string): { platform: ContentPlatform; label: string } {
  const value = raw.trim().toLowerCase();
  if (value.includes("linkedin")) return { platform: "linkedin", label: "LinkedIn" };
  if (value.includes("instagram")) return { platform: "instagram", label: "Instagram" };
  if (!raw.trim()) return { platform: "other", label: "Platform not set" };
  return { platform: "other", label: raw.trim() };
}

export function plainPostType(raw: string): string {
  const value = raw.trim().replace(/\s*\/\s*/g, " and ").replace(/\s+/g, " ");
  return value || "Post";
}

export interface ReadablePost {
  headlineLabel: string | null;
  headline: string | null;
  text: string;
  hashtags: string;
}

function imageHeadline(body: string): { label: string; text: string } | null {
  const trimmed = body.trim();
  if (!trimmed) return null;
  const labelled = trimmed.match(/^image headline:\s*([\s\S]+)$/i);
  if (labelled?.[1]?.trim()) return { label: "Image headline", text: labelled[1].trim() };
  return { label: "On the image", text: trimmed };
}

export function readablePost(post: Pick<ContentPost, "platform" | "body" | "caption" | "hashtags">): ReadablePost {
  const hashtags = post.hashtags.trim();
  if (post.platform === "instagram") {
    const headline = imageHeadline(post.body);
    return {
      headlineLabel: headline?.label ?? null,
      headline: headline?.text ?? null,
      text: post.caption.trim() || (headline ? "" : post.body.trim()),
      hashtags,
    };
  }
  return {
    headlineLabel: null,
    headline: null,
    text: post.body.trim() || post.caption.trim(),
    hashtags,
  };
}

export function postLooksLong(readable: ReadablePost): boolean {
  const combined = [readable.headline, readable.text, readable.hashtags].filter(Boolean).join("\n\n");
  if (!combined) return false;
  return combined.split(/\n/).length > 4 || combined.length > 280;
}

function approvedOf(raw: string): boolean | null {
  const value = raw.trim().toLowerCase();
  if (!value) return null;
  if (["yes", "y", "true", "approved"].includes(value)) return true;
  if (["no", "n", "false"].includes(value)) return false;
  return null;
}

function statusOf(postUrl: string | null, approved: boolean | null): { status: ContentStatus; label: string } {
  if (postUrl) return { status: "posted", label: "Posted" };
  if (approved === true) return { status: "approved", label: "Approved" };
  if (approved === false) return { status: "waiting", label: "Waiting for approval" };
  return { status: "draft", label: "Draft" };
}

function parseCount(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}

function emptyEngagement(): ContentEngagement {
  return { likes: null, comments: null, shares: null, views: null, impressions: null, engagement: null };
}

export function engagementTracked(headers: string[]): boolean {
  return ENGAGEMENT_FIELDS.some(([, aliases]) => findHeader(headers, aliases) >= 0);
}

export function engagementLine(post: ContentPost, tracked: boolean): string {
  if (!tracked) return "Engagement not tracked yet";
  const parts: string[] = [];
  if (post.engagement.likes !== null) parts.push(`${post.engagement.likes} likes`);
  if (post.engagement.comments !== null) parts.push(`${post.engagement.comments} comments`);
  if (post.engagement.shares !== null) parts.push(`${post.engagement.shares} shares`);
  if (post.engagement.views !== null) parts.push(`${post.engagement.views} views`);
  if (post.engagement.impressions !== null) parts.push(`${post.engagement.impressions} impressions`);
  if (post.engagement.engagement !== null) parts.push(`${post.engagement.engagement} engagement`);
  return parts.length ? parts.join(", ") : "No engagement numbers yet";
}

export function activitySentence(post: ContentPost): string {
  const article = post.platform === "instagram" ? "an" : "a";
  const platform = post.platformLabel;
  const account = post.account || "an unnamed account";
  if (post.status === "posted") return `Posted ${article} ${platform} post on ${account}.`;
  if (post.status === "approved") return `Created ${article} ${platform} post for ${account}, approved.`;
  if (post.status === "waiting") return `Created ${article} ${platform} post for ${account}, waiting for approval.`;
  return `Drafted ${article} ${platform} post for ${account}.`;
}

export function extractContentPosts(values: string[][]): { posts: ContentPost[]; engagementTracked: boolean } {
  const headers = values[0] ?? [];
  const dateIdx = findHeader(headers, ["Date"]);
  const platformIdx = findHeader(headers, ["Platform"]);
  const accountIdx = findHeader(headers, ["Account"]);
  const typeIdx = findHeader(headers, ["Post type"]);
  const bodyIdx = findHeader(headers, ["Post text or slides"]);
  const captionIdx = findHeader(headers, ["Caption"]);
  const hashtagIdx = findHeader(headers, ["Hashtags"]);
  const imageIdx = findHeader(headers, ["Image file or Canva spec"]);
  const approvedIdx = findHeader(headers, ["Approved (Yes/No)", "Approved"]);
  const notesIdx = findHeader(headers, ["Notes"]);
  const engagementIdx = Object.fromEntries(
    ENGAGEMENT_FIELDS.map(([key, aliases]) => [key, findHeader(headers, aliases)]),
  ) as Record<keyof ContentEngagement, number>;
  const tracked = engagementTracked(headers);
  const posts: ContentPost[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const parsed = parseSheetDate(cell(row, dateIdx), OWNER_TIME_ZONE);
    const platform = platformOf(cell(row, platformIdx));
    const image = imageFromCell(cell(row, imageIdx));
    const postUrl = postedUrlFromNotes(cell(row, notesIdx));
    const status = statusOf(postUrl, approvedOf(cell(row, approvedIdx)));
    const engagement = emptyEngagement();
    if (tracked) {
      for (const [key] of ENGAGEMENT_FIELDS) {
        engagement[key] = parseCount(cell(row, engagementIdx[key]));
      }
    }
    posts.push({
      dateKey: parsed ? dayKey(parsed, OWNER_TIME_ZONE) : null,
      platform: platform.platform,
      platformLabel: platform.label,
      account: cell(row, accountIdx),
      postType: plainPostType(cell(row, typeIdx)),
      body: cell(row, bodyIdx),
      caption: cell(row, captionIdx),
      hashtags: cell(row, hashtagIdx),
      imageName: image.name,
      imageUrl: image.url,
      postUrl,
      status: status.status,
      statusLabel: status.label,
      engagement,
    });
  }
  return { posts, engagementTracked: tracked };
}

function inWeek(day: string, monday: string): boolean {
  return day >= monday && day <= shiftDay(monday, 6);
}

function platformPhrase(posts: ContentPost[]): string {
  const linkedin = posts.filter((post) => post.platform === "linkedin").length;
  const instagram = posts.filter((post) => post.platform === "instagram").length;
  const other = posts.length - linkedin - instagram;
  const parts: string[] = [];
  if (linkedin) parts.push(`${linkedin} on LinkedIn`);
  if (instagram) parts.push(`${instagram} on Instagram`);
  if (other) parts.push(`${other} on another platform`);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}

function emptyDailyMessage(day: string, today: string): string {
  return day === today ? "Nothing scheduled for today" : "Nothing scheduled for this day";
}

function summaryFor(
  view: ContentView,
  day: string,
  week: string,
  today: string,
  posts: ContentPost[],
  tracked: boolean,
): string {
  const engagement = tracked ? "" : " Engagement is not tracked yet.";
  if (posts.length === 0) {
    const empty = view === "weekly" ? `No posts in the week of ${weekInWords(week)}.` : `${emptyDailyMessage(day, today)}.`;
    return `${empty}${engagement}`;
  }
  const made = posts.length === 1 ? "1 post" : `${posts.length} posts`;
  const split = platformPhrase(posts);
  const lead =
    view === "weekly"
      ? `In the week of ${weekInWords(week)}, the Content Creator made ${made}`
      : `On ${dayInSentence(day)}, the Content Creator made ${made}`;
  return `${lead}${split ? `: ${split}` : ""}.${engagement}`;
}

function sortPosts(posts: ContentPost[]): ContentPost[] {
  return [...posts].sort((a, b) => {
    const day = (a.dateKey ?? "").localeCompare(b.dateKey ?? "");
    if (day !== 0) return day;
    if (a.platform !== b.platform) return a.platform.localeCompare(b.platform);
    return a.account.localeCompare(b.account);
  });
}

export function parseContentQuery(input: { view?: string; day?: string; week?: string }): ContentQuery {
  return {
    view: input.view === "weekly" ? "weekly" : "daily",
    day: isDayKey(input.day) ? input.day : null,
    week: isDayKey(input.week) ? mondayOf(input.week) : null,
  };
}

export function monthOf(day: string): string {
  return day.slice(0, 7);
}

export function shiftMonth(month: string, delta: number): string {
  const [year, monthNumber] = month.split("-").map(Number);
  const shifted = new Date(Date.UTC(year ?? 1970, (monthNumber ?? 1) - 1 + delta, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}`;
}

export function monthTitle(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return `${MONTH_NAMES[(monthNumber ?? 1) - 1] ?? ""} ${year ?? ""}`.trim();
}

export function monthGrid(month: string): Array<string | null> {
  const first = `${month}-01`;
  const weekday = weekdayIndex(instantForDay(first), OWNER_TIME_ZONE);
  const lead = weekday === 0 ? 6 : weekday - 1;
  const [year, monthNumber] = month.split("-").map(Number);
  const length = new Date(Date.UTC(year ?? 1970, monthNumber ?? 1, 0)).getUTCDate();
  const cells: Array<string | null> = Array.from({ length: lead }, () => null);
  for (let day = 1; day <= length; day += 1) {
    cells.push(`${month}-${String(day).padStart(2, "0")}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function contentHref(query: ContentQuery, patch: Partial<ContentQuery> = {}): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.view === "weekly") params.set("view", "weekly");
  if (next.view === "weekly" && next.week) params.set("week", next.week);
  if (next.view !== "weekly" && next.day) params.set("day", next.day);
  const search = params.toString();
  return search ? `/content?${search}` : "/content";
}

export function prepareContent(
  extracted: { posts: ContentPost[]; engagementTracked: boolean },
  query: ContentQuery,
  now = new Date(),
): PreparedContent {
  const today = dayKey(now, OWNER_TIME_ZONE);
  const thisWeek = mondayOf(today);
  const day = query.day ?? today;
  const week = query.week ?? mondayOf(day);
  const dated = extracted.posts.filter((post) => post.dateKey);
  const postCounts: Record<string, number> = {};
  for (const post of dated) {
    if (!post.dateKey) continue;
    postCounts[post.dateKey] = (postCounts[post.dateKey] ?? 0) + 1;
  }
  const shown = sortPosts(
    dated.filter((post) => (query.view === "weekly" ? inWeek(post.dateKey ?? "", week) : post.dateKey === day)),
  );
  const days = Array.from({ length: 7 }, (_, index) => {
    const key = shiftDay(week, index);
    const posts = dated.filter((post) => post.dateKey === key);
    return {
      day: key,
      label: WEEKDAYS[weekdayIndex(instantForDay(key), OWNER_TIME_ZONE)] ?? "",
      total: posts.length,
      linkedin: posts.filter((post) => post.platform === "linkedin").length,
      instagram: posts.filter((post) => post.platform === "instagram").length,
    };
  });
  return {
    query: { ...query, day, week },
    day,
    week,
    today,
    thisWeek,
    heading: query.view === "weekly" ? `Week of ${weekInWords(week)}` : dayInWords(day),
    summary: summaryFor(query.view, day, week, today, shown, extracted.engagementTracked),
    emptyMessage: query.view === "weekly" ? "No posts this week." : emptyDailyMessage(day, today),
    engagementTracked: extracted.engagementTracked,
    engagementLine: extracted.engagementTracked ? "Engagement numbers come from the sheet." : "Engagement not tracked yet",
    totalPosts: extracted.posts.length,
    shown,
    undated: extracted.posts.filter((post) => !post.dateKey),
    counts: {
      posts: shown.length,
      linkedin: shown.filter((post) => post.platform === "linkedin").length,
      instagram: shown.filter((post) => post.platform === "instagram").length,
      posted: shown.filter((post) => post.status === "posted").length,
      waiting: shown.filter((post) => post.status === "waiting").length,
    },
    days,
    postCounts,
    calendarMonth: monthOf(day),
    activity: shown.map(activitySentence),
    previousDay: shiftDay(day, -1),
    nextDay: shiftDay(day, 1),
    previousWeek: shiftDay(week, -7),
    nextWeek: shiftDay(week, 7),
    asOf: now.toISOString(),
  };
}
