import { parseSheetDate } from "@/lib/data/sheet-aggregate";
import {
  DATE_ADDED_ALIASES,
  findHeader,
  normalizeFit,
  normalizeState,
  type FitLabel,
} from "@/lib/data/sheet-config";
import { OWNER_TIME_ZONE, REPORT_TIME_ZONE, addZonedDays, monthShort, startOfZonedDay, zonedParts } from "@/lib/time";

export type LeadNiche = "HVAC" | "Dental";
export type NicheFilter = "all" | "hvac" | "dental";
export type LeadSort = "score" | "name";
export type AddedFilter = "all" | "today" | "yesterday" | "7d" | "30d";
export type SocialNetwork = "linkedin" | "facebook" | "instagram";
export type ScoreTone = "strong" | "good" | "okay" | "weak" | "none";
export type StatusTone = "good" | "warn" | "bad" | "neutral";

export interface LeadDetail {
  niche: LeadNiche;
  business: string;
  website: string;
  city: string;
  state: string;
  score: number | null;
  status: string;
  fit: FitLabel;
  teardownUrl: string;
  socialChannel: string;
  email: string;
  emailVerified: boolean;
  phone: string;
  lastTouch: string;
  nextStep: string;
  addedAt: string | null;
  linkedinUrl: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  facebookLastPost: string | null;
  instagramLastPost: string | null;
}

export interface LeadQuery {
  niche: NicheFilter;
  sort: LeadSort;
  q: string;
  status: string;
  state: string;
  added: AddedFilter;
}

export interface StatusChoice {
  slug: string;
  label: string;
  count: number;
  tone: StatusTone;
}

export interface StateChoice {
  code: string;
  count: number;
}

export interface PreparedLeads<T extends LeadDetail = LeadDetail> {
  query: LeadQuery;
  totalAll: number;
  totalHvac: number;
  totalDental: number;
  nicheTotal: number;
  windowTotal: number;
  addedCounts: Record<AddedFilter, number>;
  asOf: string;
  shown: T[];
  statuses: StatusChoice[];
  states: StateChoice[];
}

export const FIT_HELP: Record<FitLabel, string> = {
  Rebuild: "needs a new website",
  Retainer: "ongoing marketing",
  Tool: "software/tool offer",
  Manual: "needs manual review",
  Unknown: "not set yet",
};

const YES = new Set(["yes", "y", "true", "1", "verified", "x"]);

function cell(row: string[], index: number): string {
  if (index < 0) return "";
  return (row[index] ?? "").trim();
}

function isBlank(row: string[]): boolean {
  return row.every((value) => (value ?? "").trim() === "");
}

function looksSensitive(value: string): boolean {
  if (value.length > 80) return true;
  if (value.includes("@")) return true;
  if (/https?:\/\//i.test(value) || /\bwww\./i.test(value)) return true;
  return value.replace(/\D/g, "").length >= 7;
}

export function safeHttpUrl(value: string): string | null {
  const cleaned = value.replace(/[\u200b\u200c\u200d\ufeff\u00a0]/g, "").trim();
  if (!cleaned) return null;
  const embedded = cleaned.match(/https?:\/\/[^\s<>]+/i);
  const candidate = (embedded ? embedded[0] : cleaned).replace(/[),.;]+$/, "");
  const withProtocol = /^https?:\/\//i.test(candidate) ? candidate : `https://${candidate}`;
  if (withProtocol.length > 2000 || /[\s<>]/.test(withProtocol)) return null;
  let url: URL;
  try {
    url = new URL(withProtocol);
  } catch {
    return null;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return null;
  if (!url.hostname.includes(".")) return null;
  return url.toString();
}

export function displayDomain(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, "");
  } catch {
    return url
      .replace(/^https?:\/\//i, "")
      .replace(/^www\./i, "")
      .replace(/\/+$/, "")
      .split("/")[0];
  }
}

export function emailHref(email: string): string | null {
  const trimmed = email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) return null;
  return `mailto:${trimmed}`;
}

const PLACEHOLDERS = new Set(["none", "n/a", "na", "n.a", "n.a.", "-", "—", "not found", "null", "no", "unknown"]);

function isPlaceholder(value: string): boolean {
  return PLACEHOLDERS.has(value.trim().toLowerCase());
}

export function asHttpUrl(value: string): string | null {
  const trimmed = value.replace(/[\u200b\u200c\u200d\ufeff\u00a0]/g, "").trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".")) return null;
    return trimmed;
  } catch {
    return null;
  }
}

export function socialUrl(network: SocialNetwork, raw: string): string | null {
  const trimmed = raw.replace(/[\u200b\u200c\u200d\ufeff\u00a0]/g, "").trim();
  if (isPlaceholder(trimmed)) return null;
  const direct = asHttpUrl(trimmed);
  if (direct) return direct;
  if (/^(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}(?:\/.*)?$/i.test(trimmed)) {
    return `https://${trimmed.replace(/^\/+/, "")}`;
  }
  if (network === "instagram") {
    const handle = trimmed.replace(/^@/, "").replace(/^\/+/, "");
    if (/^[A-Za-z0-9._]{1,30}$/.test(handle)) return `https://instagram.com/${handle}`;
  }
  if (network === "facebook") {
    const slug = trimmed.replace(/^@/, "").replace(/\s+/g, "");
    if (/^[A-Za-z0-9.\-_]{1,80}$/.test(slug)) return `https://facebook.com/${slug}`;
  }
  if (network === "linkedin") {
    const path = trimmed.replace(/^\/+/, "");
    if (/^(?:in|company)\/[A-Za-z0-9\-_%]+\/?$/i.test(path)) return `https://www.linkedin.com/${path}`;
  }
  return null;
}

export function bestNetwork(channel: string): SocialNetwork | null {
  const value = channel.toLowerCase();
  if (value.includes("linkedin")) return "linkedin";
  if (value.includes("instagram") || value.includes("insta")) return "instagram";
  if (value.includes("facebook")) return "facebook";
  return null;
}

export function phoneHref(phone: string): string | null {
  const trimmed = phone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 7) return null;
  const href = trimmed.startsWith("+") ? `+${digits}` : digits;
  return `tel:${href}`;
}

export function formatLocation(city: string, state: string): string {
  const place = city.trim();
  const region = state === "Unknown" || state === "Other" ? "" : state;
  if (place && region) return `${place}, ${region}`;
  if (place) return place;
  if (region) return region;
  return "Location not listed";
}

export function scorePresentation(score: number | null): { text: string; word: string; tone: ScoreTone } {
  if (score === null) return { text: "No score", word: "", tone: "none" };
  const shown = Number.isInteger(score) ? String(score) : score.toFixed(1);
  const text = score <= 10 ? `${shown}/10` : shown;
  if (score > 8) return { text, word: "Strong", tone: "strong" };
  if (score > 6) return { text, word: "Good", tone: "good" };
  if (score > 4) return { text, word: "Okay", tone: "okay" };
  return { text, word: "Weak", tone: "weak" };
}

export function statusPresentation(raw: string): { label: string; slug: string; tone: StatusTone } {
  const value = raw.trim().replace(/\s+/g, " ");
  const key = value.toLowerCase();
  if (!value) return { label: "No status", slug: "none", tone: "neutral" };
  if (key.startsWith("teardown ready")) return { label: "Report ready", slug: "report-ready", tone: "good" };
  if (key.startsWith("parked")) return { label: "On hold", slug: "on-hold", tone: "warn" };
  if (key.startsWith("excluded")) return { label: "Not a fit", slug: "not-a-fit", tone: "bad" };
  if (key === "researched") return { label: "Researched", slug: "researched", tone: "neutral" };
  if (looksSensitive(value)) return { label: "Other", slug: "other", tone: "neutral" };
  const slug = key.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "other";
  return { label: value, slug, tone: "neutral" };
}

export function formatLastTouch(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  const parsed = parseSheetDate(trimmed);
  if (parsed) {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: REPORT_TIME_ZONE,
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(parsed);
  }
  if (looksSensitive(trimmed) || trimmed.length > 40) return "";
  return trimmed;
}

function parseScore(value: string): number | null {
  const match = value.trim().match(/-?\d+(?:\.\d+)?/);
  if (!match) return null;
  const score = Number(match[0]);
  return Number.isFinite(score) ? score : null;
}

function readGrid(values: string[][], niche: LeadNiche): { idKey: string; lead: LeadDetail }[] {
  const headers = values[0] ?? [];
  const idIdx = findHeader(headers, ["Lead ID"]);
  const businessIdx = findHeader(headers, ["Business name"]);
  const websiteIdx = findHeader(headers, ["Website"]);
  const cityIdx = findHeader(headers, ["City"]);
  const stateIdx = findHeader(headers, ["State"]);
  const scoreIdx = findHeader(headers, ["Score"]);
  const statusIdx = findHeader(headers, ["Status"]);
  const fitIdx = findHeader(headers, ["Fit"]);
  const teardownIdx = findHeader(headers, ["Teardown link"]);
  const socialIdx = findHeader(headers, ["Best social channel"]);
  const emailIdx = findHeader(headers, ["Email"]);
  const verifiedIdx = findHeader(headers, ["Email verified"]);
  const phoneIdx = findHeader(headers, ["Phone"]);
  const touchIdx = findHeader(headers, ["Last touch"]);
  const nextIdx = findHeader(headers, ["Next step"]);
  const addedIdx = findHeader(headers, DATE_ADDED_ALIASES);
  const linkedinIdx = findHeader(headers, ["LinkedIn URL"]);
  const facebookIdx = findHeader(headers, ["Facebook page"]);
  const instagramIdx = findHeader(headers, ["Instagram account"]);
  const facebookPostIdx = findHeader(headers, ["Facebook last post"]);
  const instagramPostIdx = findHeader(headers, ["Instagram last post"]);
  const leads: { idKey: string; lead: LeadDetail }[] = [];
  for (const row of values.slice(1)) {
    if (isBlank(row)) continue;
    const statusRaw = cell(row, statusIdx);
    leads.push({
      idKey: cell(row, idIdx).toLowerCase(),
      lead: {
      niche,
      business: cell(row, businessIdx),
      website: safeHttpUrl(cell(row, websiteIdx)) ?? "",
      city: cell(row, cityIdx),
      state: normalizeState(cell(row, stateIdx)),
      score: parseScore(cell(row, scoreIdx)),
      status: looksSensitive(statusRaw) ? "" : statusRaw.replace(/\s+/g, " ").trim(),
      fit: normalizeFit(cell(row, fitIdx)),
      teardownUrl: safeHttpUrl(cell(row, teardownIdx)) ?? "",
      socialChannel: looksSensitive(cell(row, socialIdx)) ? "" : cell(row, socialIdx),
      email: cell(row, emailIdx),
      emailVerified: YES.has(cell(row, verifiedIdx).toLowerCase()),
      phone: cell(row, phoneIdx),
      lastTouch: formatLastTouch(cell(row, touchIdx)),
      nextStep: cell(row, nextIdx).slice(0, 500),
      addedAt: parseSheetDate(cell(row, addedIdx), OWNER_TIME_ZONE)?.toISOString() ?? null,
      linkedinUrl: socialUrl("linkedin", cell(row, linkedinIdx)),
      facebookUrl: socialUrl("facebook", cell(row, facebookIdx)),
      instagramUrl: socialUrl("instagram", cell(row, instagramIdx)),
      facebookLastPost: parseSheetDate(cell(row, facebookPostIdx), OWNER_TIME_ZONE)?.toISOString() ?? null,
      instagramLastPost: parseSheetDate(cell(row, instagramPostIdx), OWNER_TIME_ZONE)?.toISOString() ?? null,
      },
    });
  }
  return leads;
}

export function extractLeadRecords(hvac: string[][], dental: string[][]): { idKey: string; lead: LeadDetail }[] {
  return [...readGrid(hvac, "HVAC"), ...readGrid(dental, "Dental")];
}

export function extractLeadDetails(hvac: string[][], dental: string[][]): LeadDetail[] {
  return extractLeadRecords(hvac, dental).map((record) => record.lead);
}

export function parseLeadQuery(input: {
  niche?: string;
  sort?: string;
  q?: string;
  status?: string;
  state?: string;
  added?: string;
}): LeadQuery {
  const niche = input.niche === "hvac" || input.niche === "dental" ? input.niche : "all";
  const sort = input.sort === "name" ? "name" : "score";
  const added: AddedFilter =
    input.added === "today" || input.added === "yesterday" || input.added === "7d" || input.added === "30d"
      ? input.added
      : "all";
  return {
    niche,
    sort,
    q: (input.q ?? "").trim().slice(0, 80),
    status: (input.status ?? "").trim().toLowerCase().slice(0, 40),
    state: (input.state ?? "").trim().toUpperCase().slice(0, 2),
    added,
  };
}

export function addedWindow(filter: AddedFilter, now: Date): { start: Date; end: Date } | null {
  if (filter === "all") return null;
  const today = startOfZonedDay(now, OWNER_TIME_ZONE);
  const tomorrow = addZonedDays(today, 1, OWNER_TIME_ZONE);
  if (filter === "today") return { start: today, end: tomorrow };
  if (filter === "yesterday") return { start: addZonedDays(today, -1, OWNER_TIME_ZONE), end: today };
  const back = filter === "7d" ? 6 : 29;
  return { start: addZonedDays(today, -back, OWNER_TIME_ZONE), end: tomorrow };
}

export function leadInAddedWindow(lead: LeadDetail, filter: AddedFilter, now: Date): boolean {
  const window = addedWindow(filter, now);
  if (!window) return true;
  if (!lead.addedAt) return false;
  const time = new Date(lead.addedAt).getTime();
  return time >= window.start.getTime() && time < window.end.getTime();
}

export function addedPhrase(iso: string | null, now: Date): string {
  if (!iso) return "Added before date tracking";
  const diff = Math.round(
    (startOfZonedDay(now, OWNER_TIME_ZONE).getTime() - startOfZonedDay(new Date(iso), OWNER_TIME_ZONE).getTime()) / 86400000,
  );
  if (diff <= 0) return "Added today";
  if (diff === 1) return "Added yesterday";
  if (diff < 7) return `Added ${diff} days ago`;
  const parts = zonedParts(new Date(iso), OWNER_TIME_ZONE);
  const nowParts = zonedParts(now, OWNER_TIME_ZONE);
  const label = `${parts.day} ${monthShort(parts.month)}`;
  return parts.year === nowParts.year ? `Added ${label}` : `Added ${label} ${parts.year}`;
}

export function lastPostPhrase(iso: string | null, now: Date): string | null {
  if (!iso) return null;
  const diff = Math.round(
    (startOfZonedDay(now, OWNER_TIME_ZONE).getTime() - startOfZonedDay(new Date(iso), OWNER_TIME_ZONE).getTime()) / 86400000,
  );
  if (diff <= 0) return "Last post: today";
  if (diff === 1) return "Last post: yesterday";
  if (diff < 7) return `Last post: ${diff} days ago`;
  if (diff < 60) {
    const weeks = Math.max(1, Math.round(diff / 7));
    return `Last post: ${weeks} ${weeks === 1 ? "week" : "weeks"} ago`;
  }
  const parts = zonedParts(new Date(iso), OWNER_TIME_ZONE);
  return `Last post: ${parts.day} ${monthShort(parts.month)}`;
}

export function emptyAddedMessage(filter: AddedFilter, now: Date): string {
  const parts = zonedParts(now, OWNER_TIME_ZONE);
  const when = `${parts.day} ${monthShort(parts.month)}`;
  const period =
    filter === "today"
      ? "today"
      : filter === "yesterday"
        ? "yesterday"
        : filter === "7d"
          ? "in the last 7 days"
          : "in the last 30 days";
  return `No leads added ${period} yet. Leads found before ${when} don't have a date, see All time.`;
}

export function leadHref(query: LeadQuery, patch: Partial<LeadQuery> = {}): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.niche !== "all") params.set("niche", next.niche);
  if (next.sort !== "score") params.set("sort", next.sort);
  if (next.q) params.set("q", next.q);
  if (next.status) params.set("status", next.status);
  if (next.state) params.set("state", next.state);
  if (next.added !== "all") params.set("added", next.added);
  const search = params.toString();
  return search ? `/leads?${search}` : "/leads";
}

function matchesSearch(lead: LeadDetail, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return lead.business.toLowerCase().includes(needle) || lead.city.toLowerCase().includes(needle);
}

function byScore(a: LeadDetail, b: LeadDetail): number {
  if (a.score === null && b.score === null) return a.business.localeCompare(b.business);
  if (a.score === null) return 1;
  if (b.score === null) return -1;
  if (b.score !== a.score) return b.score - a.score;
  return a.business.localeCompare(b.business);
}

function byName(a: LeadDetail, b: LeadDetail): number {
  const left = a.business || "\uffff";
  const right = b.business || "\uffff";
  const named = left.localeCompare(right);
  if (named !== 0) return named;
  return byScore(a, b);
}

export function prepareLeads<T extends LeadDetail>(
  leads: T[],
  query: LeadQuery,
  now = new Date(),
): PreparedLeads<T> {
  const totalHvac = leads.filter((lead) => lead.niche === "HVAC").length;
  const totalDental = leads.filter((lead) => lead.niche === "Dental").length;
  const nicheLeads = leads.filter((lead) => {
    if (query.niche === "hvac") return lead.niche === "HVAC";
    if (query.niche === "dental") return lead.niche === "Dental";
    return true;
  });
  const statuses = new Map<string, StatusChoice>();
  const states = new Map<string, number>();
  for (const lead of nicheLeads) {
    const status = statusPresentation(lead.status);
    const existing = statuses.get(status.slug);
    if (existing) existing.count += 1;
    else statuses.set(status.slug, { ...status, count: 1 });
    if (lead.state !== "Unknown" && lead.state !== "Other") {
      states.set(lead.state, (states.get(lead.state) ?? 0) + 1);
    }
  }
  const knownStatus = query.status ? statuses.has(query.status) : false;
  const knownState = query.state ? states.has(query.state) : false;
  const addedCounts: Record<AddedFilter, number> = {
    all: nicheLeads.length,
    today: nicheLeads.filter((lead) => leadInAddedWindow(lead, "today", now)).length,
    yesterday: nicheLeads.filter((lead) => leadInAddedWindow(lead, "yesterday", now)).length,
    "7d": nicheLeads.filter((lead) => leadInAddedWindow(lead, "7d", now)).length,
    "30d": nicheLeads.filter((lead) => leadInAddedWindow(lead, "30d", now)).length,
  };
  const inWindow = nicheLeads.filter((lead) => leadInAddedWindow(lead, query.added, now));
  const shown = inWindow
    .filter((lead) => matchesSearch(lead, query.q))
    .filter((lead) => !knownStatus || statusPresentation(lead.status).slug === query.status)
    .filter((lead) => !knownState || lead.state === query.state)
    .sort(query.sort === "name" ? byName : byScore);
  return {
    query: {
      ...query,
      status: knownStatus ? query.status : "",
      state: knownState ? query.state : "",
    },
    totalAll: leads.length,
    totalHvac,
    totalDental,
    nicheTotal: nicheLeads.length,
    windowTotal: inWindow.length,
    addedCounts,
    asOf: now.toISOString(),
    shown,
    statuses: [...statuses.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
    states: [...states.entries()]
      .map(([code, count]) => ({ code, count }))
      .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code)),
  };
}

export function cacheControlFor(pathname: string): Record<string, string> | null {
  if (pathname !== "/leads" && pathname !== "/social" && pathname !== "/content" && pathname !== "/instagram" && pathname !== "/linkedin") return null;
  return {
    "Cache-Control": "private, no-store",
    "CDN-Cache-Control": "no-store",
    "Vercel-CDN-Cache-Control": "no-store",
  };
}
