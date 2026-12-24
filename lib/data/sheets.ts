import { createSign } from "node:crypto";
import { cacheLife } from "next/cache";
import { aggregateWorkbook, gridsFromValueRanges, toSafeWorkbook, type SheetSnapshot } from "@/lib/data/sheet-aggregate";
import { extractContentPosts, type ContentPost } from "@/lib/data/content-queue";
import {
  extractInstagramAccounts,
  extractInstagramStats,
  instagramSpreadsheetId,
  type InstagramAccount,
  type InstagramStatsPoint,
} from "@/lib/data/instagram-growth";
import {
  extractLinkedInComments,
  extractLinkedInLog,
  extractLinkedInPeople,
  linkedInSpreadsheetId,
  type LinkedInComment,
  type LinkedInDayLog,
  type LinkedInPerson,
} from "@/lib/data/linkedin-outreach";
import { extractLeadRecords, type LeadDetail } from "@/lib/data/lead-list";
import { attachOutreach, extractSocialRecords, type SocialItem } from "@/lib/data/social-queue";
import { sheetRanges } from "@/lib/data/sheet-config";
import { assertSheetsEnv, normalizePrivateKey, readServiceAccount, safeSheetError } from "@/lib/data/sheet-errors";
import type { Env, MetricsAdapter, RangeKey } from "@/lib/data/types";

const SHEETS_SCOPE = "https://www.googleapis.com/auth/spreadsheets.readonly";
const TOKEN_URL = "https://oauth2.googleapis.com/token";

function sheetError(status: number): Error {
  if (status === 401 || status === 403) {
    return new Error(
      `Google Sheets denied the read (${status}). Share the sheet with the service account as a viewer.`,
    );
  }
  if (status === 400) {
    return new Error(
      "Google Sheets rejected a tab range. Expected HVAC_Leads, Dental_Leads, Email_Queue, Social_Queue, Content_Queue, Clients, Website_Track, and Pipeline.",
    );
  }
  return new Error(`Google Sheets request failed (${status}).`);
}

async function serviceAccountToken(email: string, privateKey: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const claim = Buffer.from(
    JSON.stringify({
      iss: email,
      scope: SHEETS_SCOPE,
      aud: TOKEN_URL,
      iat: now,
      exp: now + 3600,
    }),
  ).toString("base64url");
  const unsigned = `${header}.${claim}`;
  let signature: string;
  try {
    const signer = createSign("RSA-SHA256");
    signer.update(unsigned);
    signature = signer.sign(normalizePrivateKey(privateKey)).toString("base64url");
  } catch {
    throw new Error(
      "The service account private key could not be read. Check GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.",
    );
  }
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: `${unsigned}.${signature}`,
  });
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      "Google rejected the service account. Check GOOGLE_SERVICE_ACCOUNT_JSON, or GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.",
    );
  }
  let payload: { access_token?: string };
  try {
    payload = (await response.json()) as { access_token?: string };
  } catch {
    throw new Error("Google rejected the service account.");
  }
  if (!payload.access_token) throw new Error("Google rejected the service account.");
  return payload.access_token;
}

async function fetchGrids(spreadsheetId: string): Promise<ReturnType<typeof gridsFromValueRanges>> {
  const account = readServiceAccount(process.env);
  const token = await serviceAccountToken(account.email, account.privateKey);
  const endpoint = new URL(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet`,
  );
  for (const range of sheetRanges()) endpoint.searchParams.append("ranges", range);
  endpoint.searchParams.set("majorDimension", "ROWS");
  endpoint.searchParams.set("valueRenderOption", "FORMATTED_VALUE");
  endpoint.searchParams.set("dateTimeRenderOption", "FORMATTED_STRING");
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) throw sheetError(response.status);
  let payload: { valueRanges?: { values?: string[][] }[] };
  try {
    payload = (await response.json()) as { valueRanges?: { values?: string[][] }[] };
  } catch {
    throw new Error("Google Sheets returned an unreadable response.");
  }
  return gridsFromValueRanges(payload.valueRanges ?? []);
}

async function readCachedSheet(spreadsheetId: string): Promise<{
  workbook: ReturnType<typeof toSafeWorkbook>;
  leads: ReturnType<typeof attachOutreach>;
  social: SocialItem[];
  content: { posts: ContentPost[]; engagementTracked: boolean };
}> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  const grids = await fetchGrids(spreadsheetId);
  const leadRecords = extractLeadRecords(grids.hvacLeads, grids.dentalLeads);
  const socialRecords = extractSocialRecords(grids.social, grids.hvacLeads, grids.dentalLeads);
  return {
    workbook: toSafeWorkbook(grids),
    leads: attachOutreach(leadRecords, socialRecords),
    social: socialRecords.map((record) => record.item),
    content: extractContentPosts(grids.content),
  };
}

export async function loadSheetSnapshot(env: Env, rangeKey: RangeKey, now: Date): Promise<SheetSnapshot> {
  const spreadsheetId = assertSheetsEnv(env);
  try {
    const cached = await readCachedSheet(spreadsheetId);
    return aggregateWorkbook(cached.workbook, rangeKey, now);
  } catch (error) {
    throw new Error(safeSheetError(error));
  }
}

export async function loadSocialQueue(env: Env): Promise<SocialItem[]> {
  const spreadsheetId = assertSheetsEnv(env);
  try {
    const cached = await readCachedSheet(spreadsheetId);
    return cached.social;
  } catch (error) {
    throw new Error(safeSheetError(error));
  }
}

async function fetchInstagramWorkbook(spreadsheetId: string): Promise<{
  accounts: InstagramAccount[];
  stats: InstagramStatsPoint[];
}> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  const account = readServiceAccount(process.env);
  const token = await serviceAccountToken(account.email, account.privateKey);
  const metaResponse = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties.title`,
    { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" },
  );
  if (!metaResponse.ok) throw sheetError(metaResponse.status);
  const meta = (await metaResponse.json()) as { sheets?: { properties?: { title?: string } }[] };
  const titles = (meta.sheets ?? []).map((sheet) => sheet.properties?.title ?? "").filter(Boolean);
  const prospects = titles.find((title) => title === "Instagram_Prospects") ?? titles[0];
  if (!prospects) throw new Error("The Instagram sheet has no tabs to read.");
  const statsTitle = titles.find((title) => /instagram.?stats/i.test(title) || /stats/i.test(title));
  const ranges = [`'${prospects.replace(/'/g, "''")}'!A1:ZZ`];
  if (statsTitle) ranges.push(`'${statsTitle.replace(/'/g, "''")}'!A1:ZZ`);
  const endpoint = new URL(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet`,
  );
  for (const range of ranges) endpoint.searchParams.append("ranges", range);
  endpoint.searchParams.set("majorDimension", "ROWS");
  endpoint.searchParams.set("valueRenderOption", "FORMATTED_VALUE");
  endpoint.searchParams.set("dateTimeRenderOption", "FORMATTED_STRING");
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok) throw sheetError(response.status);
  const payload = (await response.json()) as { valueRanges?: { values?: string[][] }[] };
  const grids = payload.valueRanges ?? [];
  return {
    accounts: extractInstagramAccounts(grids[0]?.values ?? []),
    stats: statsTitle ? extractInstagramStats(grids[1]?.values ?? []) : [],
  };
}

export async function loadInstagramGrowth(env: Env): Promise<{
  accounts: InstagramAccount[];
  stats: InstagramStatsPoint[];
}> {
  readServiceAccount(env);
  try {
    return await fetchInstagramWorkbook(instagramSpreadsheetId(env));
  } catch (error) {
    throw new Error(safeSheetError(error));
  }
}

export type LinkedInLoad =
  | { ok: true; people: LinkedInPerson[]; comments: LinkedInComment[]; log: LinkedInDayLog[] }
  | { ok: false; message: string };

async function fetchLinkedInWorkbook(spreadsheetId: string): Promise<{
  people: LinkedInPerson[];
  comments: LinkedInComment[];
  log: LinkedInDayLog[];
}> {
  "use cache";
  cacheLife({ stale: 60, revalidate: 300, expire: 3600 });
  const account = readServiceAccount(process.env);
  const token = await serviceAccountToken(account.email, account.privateKey);
  const endpoint = new URL(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values:batchGet`,
  );
  for (const tab of ["Prospects", "Comments", "Daily_Log"]) {
    endpoint.searchParams.append("ranges", `'${tab}'!A1:ZZ`);
  }
  endpoint.searchParams.set("majorDimension", "ROWS");
  endpoint.searchParams.set("valueRenderOption", "FORMATTED_VALUE");
  endpoint.searchParams.set("dateTimeRenderOption", "FORMATTED_STRING");
  const response = await fetch(endpoint, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (response.status === 403 || response.status === 401) {
    throw new Error("LINKEDIN_UNSHARED");
  }
  if (!response.ok) throw sheetError(response.status);
  const payload = (await response.json()) as { valueRanges?: { values?: string[][] }[] };
  const grids = payload.valueRanges ?? [];
  return {
    people: extractLinkedInPeople(grids[0]?.values ?? []),
    comments: extractLinkedInComments(grids[1]?.values ?? []),
    log: extractLinkedInLog(grids[2]?.values ?? []),
  };
}

export async function loadLinkedInOutreach(env: Env): Promise<LinkedInLoad> {
  try {
    readServiceAccount(env);
    const data = await fetchLinkedInWorkbook(linkedInSpreadsheetId(env));
    return { ok: true, ...data };
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "LINKEDIN_UNSHARED" || /403|denied|not shared/i.test(message)) {
      return { ok: false, message: "The LinkedIn tracker isn't shared with the dashboard yet" };
    }
    return { ok: false, message: "The LinkedIn tracker could not be read right now." };
  }
}

export async function loadContentQueue(env: Env): Promise<{ posts: ContentPost[]; engagementTracked: boolean }> {
  const spreadsheetId = assertSheetsEnv(env);
  try {
    const cached = await readCachedSheet(spreadsheetId);
    return cached.content;
  } catch (error) {
    throw new Error(safeSheetError(error));
  }
}

export async function loadLeadDirectory(env: Env): Promise<Array<LeadDetail & { outreach: SocialItem[] }>> {
  const spreadsheetId = assertSheetsEnv(env);
  try {
    const cached = await readCachedSheet(spreadsheetId);
    return cached.leads;
  } catch (error) {
    throw new Error(safeSheetError(error));
  }
}

export function createSheetsAdapter(env: Env): MetricsAdapter {
  assertSheetsEnv(env);
  return {
    source: {
      kind: "sheets",
      label: "Google Sheet",
      detail: "Live counts from the private sheet.",
    },
    async getRuns() {
      throw new Error("The Google Sheet source publishes counts only.");
    },
  };
}
