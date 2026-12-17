import { zonedDateTime } from "@/lib/time";
import { leadsToRuns, type TrackerLead } from "@/lib/data/leads";
import {
  AGENT_IDS,
  isAgentId,
  METRIC_KEYS,
  type AgentRun,
  type Brand,
  type MetricKey,
  type RunStatus,
  type Vertical,
} from "@/lib/data/types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function normKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, "");
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`${label} must be an object.`);
  return value;
}

export function normalizeRecord(value: unknown, label: string): Record<string, string> {
  const record = asRecord(value, label);
  const out: Record<string, string> = {};
  const write = (key: string, raw: unknown) => {
    if (raw === null || raw === undefined) return;
    if (typeof raw === "object") return;
    out[normKey(key)] = String(raw).trim();
  };
  for (const [key, raw] of Object.entries(record)) {
    if (key === "metrics" && isRecord(raw)) {
      for (const [metric, metricValue] of Object.entries(raw)) write(metric, metricValue);
      continue;
    }
    write(key, raw);
  }
  return out;
}

function field(record: Record<string, string>, ...keys: string[]): string {
  for (const key of keys) {
    const value = record[normKey(key)];
    if (value) return value;
  }
  return "";
}

function parseBool(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  return ["yes", "y", "true", "1", "x", "checked"].includes(normalized);
}

function parseScored(value: string): boolean {
  if (!value) return false;
  if (parseBool(value)) return true;
  const numeric = Number(value);
  return Number.isFinite(numeric) && numeric > 0;
}

function parsePresence(value: string): boolean {
  if (!value) return false;
  const normalized = value.trim().toLowerCase();
  if (["no", "false", "0", "n"].includes(normalized)) return false;
  if (parseBool(value)) return true;
  const digits = value.replace(/\D/g, "");
  return digits.length >= 7 || value.trim().length > 2;
}

function parseFit(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return false;
  return !["no", "false", "0", "n", "low", "none"].includes(normalized);
}

function parseWhen(value: string, label: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const [year, month, day] = value.split("-").map(Number);
    return zonedDateTime(year, month, day, 12, 0);
  }
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`${label} has an invalid date "${value}". Use ISO 8601.`);
  }
  return parsed;
}

function parseVertical(value: string, label: string, fallback: Vertical | undefined): Vertical | undefined {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return fallback;
  if (["hvac", "contractor", "contractors"].includes(normalized)) return "hvac";
  if (["dental", "dentist", "dentistry"].includes(normalized)) return "dental";
  throw new Error(`${label} vertical "${value}" must be hvac or dental.`);
}

function parseBrand(value: string, label: string): Brand | undefined {
  const normalized = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (!normalized) return undefined;
  if (["hvac-digitals", "hvac", "hvacedigitals"].includes(normalized)) return "hvac-digitals";
  if (normalized === "morosoft") return "morosoft";
  if (["personal", "nauman"].includes(normalized)) return "personal";
  throw new Error(`${label} brand "${value}" must be hvac-digitals, morosoft, or personal.`);
}

function parseStatus(value: string, label: string): RunStatus {
  const normalized = value.trim().toLowerCase();
  if (!normalized || normalized === "success" || normalized === "ok") return "success";
  if (normalized === "failure" || normalized === "failed" || normalized === "error") return "failure";
  if (normalized === "partial") return "partial";
  throw new Error(`${label} status "${value}" must be success, failure, or partial.`);
}

function parseLeadRecord(record: Record<string, string>, label: string): TrackerLead {
  const date = field(record, "date", "startedAt", "createdAt", "loggedAt", "timestamp");
  if (!date) throw new Error(`${label} is missing a date.`);
  const business = field(record, "business", "company", "name");
  if (!business) throw new Error(`${label} is missing a business name.`);
  const vertical = parseVertical(field(record, "vertical", "niche"), label, "hvac");
  return {
    at: parseWhen(date, label),
    business,
    vertical: vertical ?? "hvac",
    scored: parseScored(field(record, "score", "leadScore", "scored")),
    mobile: parsePresence(field(record, "mobile", "mobileChecked", "phone")),
    social: parsePresence(field(record, "social", "socialProfile", "socials")),
    fit: parseFit(field(record, "productFit", "fit")),
    teardown: parseBool(field(record, "teardown", "teardownMade")),
    email: parseBool(field(record, "email", "emailSent", "outreach")),
    linkedin: parseBool(field(record, "linkedin", "linkedinSent")),
    instagram: parseBool(field(record, "instagram", "instagramSent")),
    reply: parseBool(field(record, "reply", "replied")),
    meeting: parseBool(field(record, "meeting", "meetingBooked")),
  };
}

const seenFallback = new Set<string>();

function uniqueId(preferred: string, index: number): string {
  const base = preferred || `run-${index + 1}`;
  if (!seenFallback.has(base)) {
    seenFallback.add(base);
    return base;
  }
  const next = `${base}-${index + 1}`;
  seenFallback.add(next);
  return next;
}

function parseRunRecord(record: Record<string, string>, index: number): AgentRun {
  const label = `runs[${index + 1}]`;
  const agentRaw = field(record, "agentId", "agent");
  if (!isAgentId(agentRaw)) {
    throw new Error(`${label} has unknown agentId "${agentRaw}". Use one of: ${AGENT_IDS.join(", ")}.`);
  }
  const startedRaw = field(record, "startedAt", "timestamp", "date");
  if (!startedRaw) throw new Error(`${label} is missing startedAt.`);
  const title = field(record, "title");
  if (!title) throw new Error(`${label} is missing a title.`);
  const metrics: Partial<Record<MetricKey, number>> = {};
  for (const key of METRIC_KEYS) {
    const raw = record[normKey(key)];
    if (!raw) continue;
    const numeric = Number(raw);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new Error(`${label} metric ${key} must be a non-negative number.`);
    }
    if (numeric > 0) metrics[key] = numeric;
  }
  const duration = Number(field(record, "durationSec", "duration") || "0");
  if (!Number.isFinite(duration) || duration < 0) {
    throw new Error(`${label} duration must be a non-negative number of seconds.`);
  }
  return {
    id: uniqueId(field(record, "id"), index),
    agentId: agentRaw,
    startedAt: parseWhen(startedRaw, label).toISOString(),
    durationSec: duration,
    status: parseStatus(field(record, "status"), label),
    title,
    detail: field(record, "detail", "notes"),
    vertical: parseVertical(field(record, "vertical"), label, undefined),
    brand: parseBrand(field(record, "brand"), label),
    metrics,
  };
}

function rowsFromUnknown(value: unknown, label: string): Record<string, string>[] {
  if (!Array.isArray(value)) throw new Error(`${label} must be an array.`);
  return value.map((row, index) => normalizeRecord(row, `${label}[${index + 1}]`));
}

export function parseMetricsPayload(body: unknown): AgentRun[] {
  seenFallback.clear();
  if (Array.isArray(body)) {
    if (body.length === 0) return [];
    const first = normalizeRecord(body[0], "row 1");
    if (first.agentid || first.agent) {
      return body.map((row, index) => parseRunRecord(normalizeRecord(row, `runs[${index + 1}]`), index));
    }
    return leadsToRuns(body.map((row, index) => parseLeadRecord(normalizeRecord(row, `leads[${index + 1}]`), `leads[${index + 1}]`)));
  }
  const record = asRecord(body, "Metrics JSON");
  if (record.runs === undefined && record.leads === undefined) {
    throw new Error("Metrics JSON must be an array, or an object with runs and/or leads.");
  }
  const runs = record.runs === undefined ? [] : rowsFromUnknown(record.runs, "runs").map(parseRunRecord);
  const leads = record.leads === undefined ? [] : leadsToRuns(rowsFromUnknown(record.leads, "leads").map((row, index) => parseLeadRecord(row, `leads[${index + 1}]`)));
  return [...runs, ...leads];
}

export function parseSheetValues(values: string[][]): AgentRun[] {
  seenFallback.clear();
  if (values.length === 0) return [];
  const headers = values[0].map(normKey);
  if (headers.every((header) => header === "")) {
    throw new Error("The sheet is missing a header row.");
  }
  const records = values
    .slice(1)
    .filter((row) => row.some((cell) => cell.trim() !== ""))
    .map((row) => {
      const record: Record<string, string> = {};
      headers.forEach((header, index) => {
        if (!header) return;
        record[header] = (row[index] ?? "").trim();
      });
      return record;
    });
  if (records.length === 0) return [];
  if (headers.includes("agentid") || headers.includes("agent")) {
    return records.map(parseRunRecord);
  }
  if (headers.includes("business") || headers.includes("company") || headers.includes("name")) {
    if (!headers.includes("date") && !headers.includes("startedat") && !headers.includes("timestamp")) {
      throw new Error("A lead tracker sheet needs a date column as well as a business column.");
    }
    return leadsToRuns(records.map((record, index) => parseLeadRecord(record, `Sheet row ${index + 2}`)));
  }
  throw new Error(
    "Could not read this sheet. Use an agentId column for a run log, or business and date columns for a lead tracker.",
  );
}
