import type { Env } from "@/lib/data/types";

export function parseSpreadsheetId(raw: string | undefined): string {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) {
    throw new Error("Set GOOGLE_SHEETS_ID to the spreadsheet id. No spreadsheet is configured.");
  }
  const fromUrl = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const id = fromUrl ? fromUrl[1] : trimmed;
  if (!/^[a-zA-Z0-9-_]+$/.test(id)) {
    throw new Error("GOOGLE_SHEETS_ID must be the spreadsheet id, or a docs.google.com spreadsheet URL.");
  }
  return id;
}

export function normalizePrivateKey(raw: string): string {
  let key = raw.trim();
  if ((key.startsWith('"') && key.endsWith('"')) || (key.startsWith("'") && key.endsWith("'"))) {
    key = key.slice(1, -1);
  }
  return key.replace(/\\n/g, "\n");
}

export interface ServiceAccount {
  email: string;
  privateKey: string;
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function readServiceAccount(env: Env): ServiceAccount {
  const jsonRaw = env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (jsonRaw) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(stripWrappingQuotes(jsonRaw));
      if (typeof parsed === "string") parsed = JSON.parse(parsed);
    } catch {
      throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON is not valid JSON.");
    }
    if (!parsed || typeof parsed !== "object") {
      throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON must be a service account key object.");
    }
    const record = parsed as Record<string, unknown>;
    const email = typeof record.client_email === "string" ? record.client_email.trim() : "";
    const key = typeof record.private_key === "string" ? record.private_key : "";
    if (!email || !key.trim()) {
      throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON must include client_email and private_key.");
    }
    return { email, privateKey: normalizePrivateKey(key) };
  }

  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() ?? "";
  const key = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim() ?? "";
  if (!email || !key) {
    throw new Error(
      "METRICS_SOURCE=sheets needs GOOGLE_SERVICE_ACCOUNT_JSON, or both GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.",
    );
  }
  return { email, privateKey: normalizePrivateKey(key) };
}

export function assertSheetsEnv(env: Env): string {
  const id = parseSpreadsheetId(env.GOOGLE_SHEETS_ID);
  readServiceAccount(env);
  return id;
}

export function safeSheetError(error: unknown): string {
  const fallback = "Google Sheets could not be read. Check the service account and GOOGLE_SHEETS_ID.";
  if (!(error instanceof Error)) return fallback;
  const message = error.message.replace(/\s+/g, " ").trim();
  if (/-----begin|ya29\.|access_token|bearer /i.test(message)) {
    return "The Google service account was rejected. Check GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.";
  }
  if (!message || message.length > 240) return fallback;
  return message;
}
