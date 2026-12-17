import {
  DATE_ADDED_ALIASES,
  FIT_LABELS,
  NO_DATE_COLUMN_NOTE,
  SCORE_BANDS,
  SENT_TOKENS,
  TAB_ORDER,
  findHeader,
  normalizeFit,
  normalizeState,
  type FitLabel,
} from "@/lib/data/sheet-config";
import { bucketsFor, inWindow, resolveRange } from "@/lib/data/range";
import type { DataSourceInfo, RangeKey } from "@/lib/data/types";
import { OWNER_TIME_ZONE, REPORT_TIME_ZONE, zonedDateTime } from "@/lib/time";

export interface SheetGrids {
  hvacLeads: string[][];
  dentalLeads: string[][];
  email: string[][];
  social: string[][];
  content: string[][];
  clients: string[][];
  websiteTrack: string[][];
  pipeline: string[][];
}

export interface CountRow {
  label: string;
  value: number;
}

export interface TrackedNumber {
  tracked: boolean;
  value: number;
}

export interface TrendPoint {
  label: string;
  value: number;
}

export interface DateScope {
  dated: boolean;
  note: string | null;
  blank: number;
  inRange: number;
  previous: number | null;
  trend: TrendPoint[] | null;
}

export interface NicheAverage {
  niche: string;
  average: number | null;
  scored: number;
}

export interface YesNoCount {
  yes: number;
  no: number;
  blank: number;
  other: number;
}

export interface LeadReport {
  total: number;
  byNiche: CountRow[];
  byState: CountRow[];
  byStatus: CountRow[];
  scoreBands: CountRow[];
  unscored: number;
  averageScoreByNiche: NicheAverage[];
  fit: CountRow[];
  teardownsReady: number;
  teardownsByNiche: CountRow[];
  emailVerified: YesNoCount;
  runsAds: YesNoCount;
  bestSocialChannel: CountRow[];
  visibility: { average: number | null; scored: number; byNiche: NicheAverage[] };
  activity: DateScope;
}

export interface EmailReport {
  rows: number;
  drafted: number;
  approved: number;
  notApproved: number;
  sent: TrackedNumber;
  fit: CountRow[];
  emailVerified: YesNoCount;
  date: DateScope;
}

export interface ChannelSlice {
  label: string;
  group: "linkedin" | "instagram" | "other";
  rows: number;
  drafted: number;
  sent: number;
  trend: TrendPoint[] | null;
}

export interface SocialReport {
  rows: number;
  drafted: number;
  sent: number;
  replies: TrackedNumber;
  meetings: TrackedNumber;
  byChannel: CountRow[];
  byStatus: CountRow[];
  channels: ChannelSlice[];
  linkedin: { rows: number; drafted: number; sent: number };
  instagram: { rows: number; drafted: number; sent: number };
  otherRows: number;
  date: DateScope;
}

export interface ContentReport {
  total: number;
  inRange: number;
  approved: number;
  byPlatform: CountRow[];
  byAccount: CountRow[];
  byPostType: CountRow[];
  date: DateScope;
}

export interface TabCount {
  rows: number;
  empty: boolean;
}

export interface SheetSnapshot {
  source: DataSourceInfo;
  range: {
    key: RangeKey;
    label: string;
    compareLabel: string;
    spanLabel: string;
    asOf: string;
  };
  leads: LeadReport;
  email: EmailReport;
  social: SocialReport;
  posts: ContentReport;
  clients: TabCount;
  websiteTrack: TabCount;
  pipelineSheet: TabCount;
  totals: {
    leads: number;
    teardownsReady: number;
    outreachDrafted: number;
    outreachSent: TrackedNumber;
    replies: TrackedNumber;
    meetings: TrackedNumber;
    posts: number;
    postsPrevious: number | null;
  };
}

type YesNo = "yes" | "no" | "blank" | "other";
type ChannelGroup = "linkedin" | "instagram" | "other";

interface SafeLead {
  niche: "HVAC" | "Dental";
  status: string;
  statusHidden: boolean;
  score: number | null;
  fit: FitLabel;
  state: string;
  teardownReady: boolean;
  addedAt: string | null;
  socialChannel: string;
  socialHidden: boolean;
  runsAds: YesNo;
  visibility: number | null;
  emailVerified: YesNo;
}

interface SafeEmail {
  fit: FitLabel;
  approved: boolean;
  emailVerified: YesNo;
}

interface SafeSocial {
  channel: string;
  channelHidden: boolean;
  channelGroup: ChannelGroup;
  status: string;
  statusHidden: boolean;
  sent: boolean;
  sentAt: string | null;
}

interface SafePost {
  date: string | null;
  platform: string;
  platformHidden: boolean;
  account: string;
  accountHidden: boolean;
  postType: string;
  postTypeHidden: boolean;
  approved: boolean;
}

export interface SafeWorkbook {
  leads: SafeLead[];
  email: SafeEmail[];
  social: SafeSocial[];
  socialHasDateSent: boolean;
  posts: SafePost[];
  postsHaveDate: boolean;
  clients: number;
  websiteTrack: number;
  pipeline: number;
}

const MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

export function parseSheetDate(value: string, timeZone = REPORT_TIME_ZONE): Date | null {
  const raw = value.trim();
  if (!raw) return null;
  const at = (year: number, month: number, day: number, hour = 12, minute = 0): Date | null => {
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    return zonedDateTime(year, month, day, hour, minute, timeZone);
  };
  const dated = raw.match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (dated && !/[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    return at(
      Number(dated[1]),
      Number(dated[2]),
      Number(dated[3]),
      dated[4] ? Number(dated[4]) : 12,
      dated[5] ? Number(dated[5]) : 0,
    );
  }
  const slash = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i);
  if (slash) {
    let month = Number(slash[1]);
    let day = Number(slash[2]);
    if (month > 12 && day <= 12) [month, day] = [day, month];
    const year = Number(slash[3]);
    if (!slash[4]) return at(year, month, day);
    let hour = Number(slash[4]);
    const minute = Number(slash[5]);
    const ampm = slash[7]?.toUpperCase();
    if (ampm === "PM" && hour < 12) hour += 12;
    if (ampm === "AM" && hour === 12) hour = 0;
    return at(year, month, day, hour, minute);
  }
  const dayMonth = raw.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (dayMonth) {
    const month = MONTHS[dayMonth[2].slice(0, 3).toLowerCase()];
    if (!month) return null;
    return at(Number(dayMonth[3]), month, Number(dayMonth[1]));
  }
  const named = raw.match(/^([A-Za-z]+)\s+(\d{1,2}),\s*(\d{4})$/);
  if (named) {
    const month = MONTHS[named[1].slice(0, 3).toLowerCase()];
    if (!month) return null;
    return at(Number(named[3]), month, Number(named[2]));
  }
  if (/^\d{4}-\d{2}-\d{2}T/.test(raw) || /[zZ]|[+-]\d{2}:?\d{2}$/.test(raw)) {
    const parsed = new Date(raw);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  if (/^\d+(\.\d+)?$/.test(raw)) {
    const serial = Number(raw);
    if (serial > 20000 && serial < 80000) {
      const utc = new Date(Date.UTC(1899, 11, 30) + Math.round(serial * 86400) * 1000);
      return at(utc.getUTCFullYear(), utc.getUTCMonth() + 1, utc.getUTCDate(), utc.getUTCHours(), utc.getUTCMinutes());
    }
  }
  return null;
}

export function saysSent(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized.includes("unsent") || normalized.includes("not sent")) return false;
  const tokens = normalized.split(/[^a-z0-9]+/).filter(Boolean);
  return SENT_TOKENS.some((token) => tokens.includes(token));
}

function isSensitive(value: string): boolean {
  if (value.length > 80) return true;
  if (value.includes("@")) return true;
  if (/https?:\/\//i.test(value) || /\bwww\./i.test(value)) return true;
  return value.replace(/\D/g, "").length >= 7;
}

function cleanLabel(raw: string): { label: string; hidden: boolean } {
  const label = raw.trim().replace(/\s+/g, " ");
  if (!label) return { label: "", hidden: false };
  if (isSensitive(label)) return { label: "", hidden: true };
  return { label, hidden: false };
}

function cell(row: string[], index: number): string {
  if (index < 0) return "";
  return (row[index] ?? "").trim();
}

function isBlank(row: string[]): boolean {
  return row.every((value) => (value ?? "").trim() === "");
}

function classifyYesNo(value: string): YesNo {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return "blank";
  if (["yes", "y", "true", "1", "verified", "x"].includes(normalized)) return "yes";
  if (["no", "n", "false", "0", "unverified"].includes(normalized)) return "no";
  return "other";
}

function parseScore(value: string): number | null {
  const match = value.trim().match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const score = Number(match[0]);
  return Number.isFinite(score) ? score : null;
}

function channelGroup(value: string): ChannelGroup {
  const tokens = value.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (tokens.includes("linkedin") || tokens.includes("li")) return "linkedin";
  if (tokens.includes("instagram") || tokens.includes("ig") || tokens.includes("insta")) return "instagram";
  return "other";
}

function countDataRows(values: string[][]): number {
  const rows = values.filter((row) => !isBlank(row));
  if (rows.length <= 1) return 0;
  return rows.length - 1;
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.round(mean * 10) / 10;
}

function countLabels(items: { label: string; hidden: boolean }[], blankLabel = "Blank"): CountRow[] {
  const groups = new Map<string, { label: string; value: number }>();
  let other = 0;
  for (const item of items) {
    if (item.hidden) {
      other += 1;
      continue;
    }
    const label = item.label || blankLabel;
    const key = label.toLowerCase();
    const existing = groups.get(key);
    if (existing) existing.value += 1;
    else groups.set(key, { label, value: 1 });
  }
  const rows = [...groups.values()].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));
  const highCardinality = rows.length > 12;
  const listed: CountRow[] = [];
  for (const row of rows) {
    if ((highCardinality && row.value < 2) || listed.length >= 12) other += row.value;
    else listed.push(row);
  }
  if (other > 0) listed.push({ label: "Other", value: other });
  return listed;
}

function yesNoCount(values: YesNo[]): YesNoCount {
  return {
    yes: values.filter((value) => value === "yes").length,
    no: values.filter((value) => value === "no").length,
    blank: values.filter((value) => value === "blank").length,
    other: values.filter((value) => value === "other").length,
  };
}

function fitRows(values: FitLabel[]): CountRow[] {
  const rows: CountRow[] = FIT_LABELS.map((label) => ({
    label,
    value: values.filter((value) => value === label).length,
  }));
  const unknown = values.filter((value) => value === "Unknown").length;
  if (unknown > 0) rows.push({ label: "Unknown", value: unknown });
  return rows;
}

function emptyDate(): DateScope {
  return { dated: false, note: NO_DATE_COLUMN_NOTE, blank: 0, inRange: 0, previous: null, trend: null };
}

function dateScope(
  dates: (string | null)[],
  columnPresent: boolean,
  rangeKey: RangeKey,
  now: Date,
  timeZone = REPORT_TIME_ZONE,
): DateScope {
  const parsed = dates.filter((value): value is string => Boolean(value));
  if (!columnPresent || parsed.length === 0) {
    return { ...emptyDate(), blank: dates.length };
  }
  const range = resolveRange(rangeKey, now, timeZone);
  const buckets = bucketsFor(range, now, timeZone);
  const inBucket = (iso: string, index: number) =>
    inWindow(iso, buckets[index].start, buckets[index].end, index === buckets.length - 1);
  return {
    dated: true,
    note: null,
    blank: dates.length - parsed.length,
    inRange: parsed.filter((iso) => inWindow(iso, range.start, range.end, true)).length,
    previous: parsed.filter((iso) => inWindow(iso, range.previousStart, range.previousEnd, false)).length,
    trend: buckets.map((bucket, index) => ({
      label: bucket.label,
      value: parsed.filter((iso) => inBucket(iso, index)).length,
    })),
  };
}

function parseLeadGrid(values: string[][], niche: "HVAC" | "Dental"): SafeLead[] {
  const headers = values[0] ?? [];
  const statusIdx = findHeader(headers, ["Status"]);
  const scoreIdx = findHeader(headers, ["Score"]);
  const fitIdx = findHeader(headers, ["Fit"]);
  const stateIdx = findHeader(headers, ["State"]);
  const teardownIdx = findHeader(headers, ["Teardown link"]);
  const addedIdx = findHeader(headers, DATE_ADDED_ALIASES);
  const socialIdx = findHeader(headers, ["Best social channel"]);
  const adsIdx = findHeader(headers, ["Runs ads"]);
  const visibilityIdx = findHeader(headers, ["Visibility score"]);
  const verifiedIdx = findHeader(headers, ["Email verified"]);
  const leads: SafeLead[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const status = cleanLabel(cell(row, statusIdx));
    const social = cleanLabel(cell(row, socialIdx));
    const link = cell(row, teardownIdx);
    const statusText = status.hidden ? "" : status.label;
    leads.push({
      niche,
      status: statusText,
      statusHidden: status.hidden,
      score: parseScore(cell(row, scoreIdx)),
      fit: normalizeFit(cell(row, fitIdx)),
      state: normalizeState(cell(row, stateIdx)),
      teardownReady: link !== "" || statusText.toLowerCase().startsWith("teardown ready"),
      addedAt: parseSheetDate(cell(row, addedIdx), OWNER_TIME_ZONE)?.toISOString() ?? null,
      socialChannel: social.hidden ? "" : social.label,
      socialHidden: social.hidden,
      runsAds: classifyYesNo(cell(row, adsIdx)),
      visibility: parseScore(cell(row, visibilityIdx)),
      emailVerified: classifyYesNo(cell(row, verifiedIdx)),
    });
  }
  return leads;
}

function parseEmailGrid(values: string[][]): SafeEmail[] {
  const headers = values[0] ?? [];
  const fitIdx = findHeader(headers, ["Fit"]);
  const verifiedIdx = findHeader(headers, ["Email verified"]);
  const approvedIdx = findHeader(headers, ["Approved (Yes/No)"]);
  const rows: SafeEmail[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    rows.push({
      fit: normalizeFit(cell(row, fitIdx)),
      approved: classifyYesNo(cell(row, approvedIdx)) === "yes",
      emailVerified: classifyYesNo(cell(row, verifiedIdx)),
    });
  }
  return rows;
}

function parseSocialGrid(values: string[][]): { rows: SafeSocial[]; hasDateSent: boolean } {
  const headers = values[0] ?? [];
  const channelIdx = findHeader(headers, ["Channel"]);
  const statusIdx = findHeader(headers, ["Status"]);
  const sentIdx = findHeader(headers, ["Date sent"]);
  const rows: SafeSocial[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const channel = cleanLabel(cell(row, channelIdx));
    const status = cleanLabel(cell(row, statusIdx));
    const sentRaw = cell(row, sentIdx);
    const statusText = status.hidden ? "" : status.label;
    rows.push({
      channel: channel.hidden ? "" : channel.label,
      channelHidden: channel.hidden,
      channelGroup: channelGroup(channel.hidden ? "" : channel.label),
      status: statusText,
      statusHidden: status.hidden,
      sent: sentRaw !== "" || saysSent(statusText),
      sentAt: parseSheetDate(sentRaw)?.toISOString() ?? null,
    });
  }
  return { rows, hasDateSent: sentIdx >= 0 };
}

function parseContentGrid(values: string[][]): { rows: SafePost[]; hasDate: boolean } {
  const headers = values[0] ?? [];
  const dateIdx = findHeader(headers, ["Date"]);
  const platformIdx = findHeader(headers, ["Platform"]);
  const accountIdx = findHeader(headers, ["Account"]);
  const typeIdx = findHeader(headers, ["Post type"]);
  const approvedIdx = findHeader(headers, ["Approved (Yes/No)"]);
  const rows: SafePost[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const platform = cleanLabel(cell(row, platformIdx));
    const account = cleanLabel(cell(row, accountIdx));
    const postType = cleanLabel(cell(row, typeIdx));
    rows.push({
      date: parseSheetDate(cell(row, dateIdx))?.toISOString() ?? null,
      platform: platform.hidden ? "" : platform.label,
      platformHidden: platform.hidden,
      account: account.hidden ? "" : account.label,
      accountHidden: account.hidden,
      postType: postType.hidden ? "" : postType.label,
      postTypeHidden: postType.hidden,
      approved: classifyYesNo(cell(row, approvedIdx)) === "yes",
    });
  }
  return { rows, hasDate: dateIdx >= 0 };
}

export function gridsFromValueRanges(ranges: { values?: string[][] }[]): SheetGrids {
  if (ranges.length !== TAB_ORDER.length) {
    throw new Error("Google Sheets returned an unexpected number of tabs.");
  }
  const values = ranges.map((range) => range.values ?? []);
  return {
    hvacLeads: values[0],
    dentalLeads: values[1],
    email: values[2],
    social: values[3],
    content: values[4],
    clients: values[5],
    websiteTrack: values[6],
    pipeline: values[7],
  };
}

export function toSafeWorkbook(grids: SheetGrids): SafeWorkbook {
  const social = parseSocialGrid(grids.social);
  const posts = parseContentGrid(grids.content);
  return {
    leads: [...parseLeadGrid(grids.hvacLeads, "HVAC"), ...parseLeadGrid(grids.dentalLeads, "Dental")],
    email: parseEmailGrid(grids.email),
    social: social.rows,
    socialHasDateSent: social.hasDateSent,
    posts: posts.rows,
    postsHaveDate: posts.hasDate,
    clients: countDataRows(grids.clients),
    websiteTrack: countDataRows(grids.websiteTrack),
    pipeline: countDataRows(grids.pipeline),
  };
}

function tabCount(rows: number): TabCount {
  return { rows, empty: rows === 0 };
}

export function aggregateWorkbook(workbook: SafeWorkbook, rangeKey: RangeKey, now: Date): SheetSnapshot {
  const range = resolveRange(rangeKey, now);
  const leads = workbook.leads;
  const leadActivity = dateScope(
    leads.map((lead) => lead.addedAt),
    leads.some((lead) => lead.addedAt !== null),
    rangeKey,
    now,
    OWNER_TIME_ZONE,
  );

  const byNiche = (["HVAC", "Dental"] as const).map((niche) => ({
    label: niche,
    value: leads.filter((lead) => lead.niche === niche).length,
  }));
  const scores = leads.map((lead) => lead.score).filter((score): score is number => score !== null);
  const scoreBands = SCORE_BANDS.map((band) => ({
    label: band.label,
    value: scores.filter((score) => band.matches(score)).length,
  }));
  const visibilityValues = leads.map((lead) => lead.visibility).filter((score): score is number => score !== null);

  const socialDates = workbook.social.map((row) => row.sentAt);
  const socialDate = dateScope(socialDates, workbook.socialHasDateSent, rangeKey, now);
  const channelGroups = new Map<string, { label: string; rows: SafeSocial[] }>();
  for (const row of workbook.social) {
    const label = row.channelHidden ? "Other" : row.channel || "Blank";
    const key = label.toLowerCase();
    const existing = channelGroups.get(key);
    if (existing) existing.rows.push(row);
    else channelGroups.set(key, { label, rows: [row] });
  }
  const channels: ChannelSlice[] = [...channelGroups.values()]
    .map(({ label, rows }) => {
      const scope = dateScope(
        rows.map((row) => row.sentAt),
        workbook.socialHasDateSent,
        rangeKey,
        now,
      );
      return {
        label,
        group: rows[0]?.channelGroup ?? "other",
        rows: rows.length,
        drafted: rows.filter((row) => !row.sent).length,
        sent: rows.filter((row) => row.sent).length,
        trend: scope.trend,
      };
    })
    .sort((a, b) => b.rows - a.rows || a.label.localeCompare(b.label));

  const slice = (group: ChannelGroup) => {
    const rows = workbook.social.filter((row) => row.channelGroup === group);
    return {
      rows: rows.length,
      drafted: rows.filter((row) => !row.sent).length,
      sent: rows.filter((row) => row.sent).length,
    };
  };

  const postDates = workbook.posts.map((post) => post.date);
  const postDate = dateScope(postDates, workbook.postsHaveDate, rangeKey, now);
  const postsInView = postDate.dated
    ? workbook.posts.filter((post) => post.date && inWindow(post.date, range.start, range.end, true))
    : workbook.posts;

  const emailRows = workbook.email.length;
  const emailApproved = workbook.email.filter((row) => row.approved).length;
  const socialSent = workbook.social.filter((row) => row.sent).length;
  const socialDrafted = workbook.social.length - socialSent;

  const notTracked: TrackedNumber = { tracked: false, value: 0 };

  return {
    source: {
      kind: "sheets",
      label: "Google Sheet",
      detail: "Live counts from the private sheet.",
    },
    range: {
      key: range.key,
      label: range.label,
      compareLabel: range.compareLabel,
      spanLabel: range.spanLabel,
      asOf: now.toISOString(),
    },
    leads: {
      total: leads.length,
      byNiche,
      byState: countLabels(leads.map((lead) => ({ label: lead.state, hidden: false })), "Unknown"),
      byStatus: countLabels(leads.map((lead) => ({ label: lead.status, hidden: lead.statusHidden }))),
      scoreBands,
      unscored: leads.length - scores.length,
      averageScoreByNiche: (["HVAC", "Dental"] as const).map((niche) => {
        const values = leads.filter((lead) => lead.niche === niche && lead.score !== null).map((lead) => lead.score as number);
        return { niche, average: average(values), scored: values.length };
      }),
      fit: fitRows(leads.map((lead) => lead.fit)),
      teardownsReady: leads.filter((lead) => lead.teardownReady).length,
      teardownsByNiche: (["HVAC", "Dental"] as const).map((niche) => ({
        label: niche,
        value: leads.filter((lead) => lead.niche === niche && lead.teardownReady).length,
      })),
      emailVerified: yesNoCount(leads.map((lead) => lead.emailVerified)),
      runsAds: yesNoCount(leads.map((lead) => lead.runsAds)),
      bestSocialChannel: countLabels(
        leads.map((lead) => ({ label: lead.socialChannel, hidden: lead.socialHidden })),
      ),
      visibility: {
        average: average(visibilityValues),
        scored: visibilityValues.length,
        byNiche: (["HVAC", "Dental"] as const).map((niche) => {
          const values = leads
            .filter((lead) => lead.niche === niche && lead.visibility !== null)
            .map((lead) => lead.visibility as number);
          return { niche, average: average(values), scored: values.length };
        }),
      },
      activity: leadActivity,
    },
    email: {
      rows: emailRows,
      drafted: emailRows,
      approved: emailApproved,
      notApproved: emailRows - emailApproved,
      sent: notTracked,
      fit: fitRows(workbook.email.map((row) => row.fit)),
      emailVerified: yesNoCount(workbook.email.map((row) => row.emailVerified)),
      date: { ...emptyDate(), blank: emailRows },
    },
    social: {
      rows: workbook.social.length,
      drafted: socialDrafted,
      sent: socialSent,
      replies: notTracked,
      meetings: notTracked,
      byChannel: countLabels(
        workbook.social.map((row) => ({ label: row.channel, hidden: row.channelHidden })),
      ),
      byStatus: countLabels(
        workbook.social.map((row) => ({ label: row.status, hidden: row.statusHidden })),
      ),
      channels,
      linkedin: slice("linkedin"),
      instagram: slice("instagram"),
      otherRows: workbook.social.filter((row) => row.channelGroup === "other").length,
      date: socialDate,
    },
    posts: {
      total: workbook.posts.length,
      inRange: postDate.dated ? postsInView.length : workbook.posts.length,
      approved: postsInView.filter((post) => post.approved).length,
      byPlatform: countLabels(postsInView.map((post) => ({ label: post.platform, hidden: post.platformHidden }))),
      byAccount: countLabels(postsInView.map((post) => ({ label: post.account, hidden: post.accountHidden }))),
      byPostType: countLabels(postsInView.map((post) => ({ label: post.postType, hidden: post.postTypeHidden }))),
      date: postDate.dated ? postDate : { ...emptyDate(), blank: workbook.posts.length },
    },
    clients: tabCount(workbook.clients),
    websiteTrack: tabCount(workbook.websiteTrack),
    pipelineSheet: tabCount(workbook.pipeline),
    totals: {
      leads: leads.length,
      teardownsReady: leads.filter((lead) => lead.teardownReady).length,
      outreachDrafted: emailRows + socialDrafted,
      outreachSent: { tracked: true, value: socialSent },
      replies: notTracked,
      meetings: notTracked,
      posts: postDate.dated ? postsInView.length : workbook.posts.length,
      postsPrevious: postDate.previous,
    },
  };
}

export function aggregateGrids(grids: SheetGrids, rangeKey: RangeKey, now: Date): SheetSnapshot {
  return aggregateWorkbook(toSafeWorkbook(grids), rangeKey, now);
}

