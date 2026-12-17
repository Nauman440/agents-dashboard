import { createSign } from "node:crypto";
import { parseSheetValues } from "@/lib/data/parse";
import type { Env, MetricsAdapter } from "@/lib/data/types";

function spreadsheetId(raw: string): string {
  const trimmed = raw.trim();
  const fromUrl = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (fromUrl) return fromUrl[1];
  if (/^[a-zA-Z0-9-_]+$/.test(trimmed)) return trimmed;
  throw new Error("GOOGLE_SHEETS_ID must be the spreadsheet id, or a docs.google.com spreadsheet URL.");
}

async function serviceAccountToken(email: string, privateKey: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: "RS256", typ: "JWT" })).toString("base64url");
  const claim = Buffer.from(
    JSON.stringify({
      iss: email,
      scope: "https://www.googleapis.com/auth/spreadsheets.readonly",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  ).toString("base64url");
  const unsigned = `${header}.${claim}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  const signature = signer.sign(privateKey.replace(/\\n/g, "\n")).toString("base64url");
  const body = new URLSearchParams({
    grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
    assertion: `${unsigned}.${signature}`,
  });
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
    cache: "no-store",
  });
  if (!response.ok) {
    throw new Error(
      `Google service account token request failed (${response.status}). Check GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.`,
    );
  }
  const payload = (await response.json()) as { access_token?: string };
  if (!payload.access_token) throw new Error("Google token response did not include an access token.");
  return payload.access_token;
}

export function createSheetsAdapter(env: Env): MetricsAdapter {
  const id = spreadsheetId(env.GOOGLE_SHEETS_ID ?? "");
  const range = (env.GOOGLE_SHEETS_RANGE ?? "Runs!A1:ZZ").trim() || "Runs!A1:ZZ";
  const apiKey = env.GOOGLE_SHEETS_API_KEY?.trim();
  const accessToken = env.GOOGLE_SHEETS_ACCESS_TOKEN?.trim();
  const serviceEmail = env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const serviceKey = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim();
  if (!apiKey && !accessToken && !(serviceEmail && serviceKey)) {
    throw new Error(
      "METRICS_SOURCE=sheets needs GOOGLE_SHEETS_API_KEY, GOOGLE_SHEETS_ACCESS_TOKEN, or both GOOGLE_SERVICE_ACCOUNT_EMAIL and GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY.",
    );
  }

  return {
    source: {
      kind: "sheets",
      label: "Google Sheet",
      detail: `Spreadsheet ${id}, range ${range}.`,
    },
    async getRuns() {
      const token =
        accessToken ||
        (serviceEmail && serviceKey ? await serviceAccountToken(serviceEmail, serviceKey) : undefined);
      const endpoint = new URL(
        `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}/values/${encodeURIComponent(range)}`,
      );
      endpoint.searchParams.set("majorDimension", "ROWS");
      if (!token && apiKey) endpoint.searchParams.set("key", apiKey);
      const response = await fetch(endpoint, {
        cache: "no-store",
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      });
      const payload = (await response.json()) as {
        values?: string[][];
        error?: { message?: string };
      };
      if (!response.ok) {
        throw new Error(
          `Google Sheets request failed (${response.status}): ${payload.error?.message ?? "unknown error"}.`,
        );
      }
      return parseSheetValues(payload.values ?? []);
    },
  };
}
