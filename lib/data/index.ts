import { createJsonAdapter } from "@/lib/data/json";
import { createSampleAdapter } from "@/lib/data/sample-adapter";
import { createSheetsAdapter } from "@/lib/data/sheets";
import type { Env, MetricsAdapter } from "@/lib/data/types";

export function isSheetsSource(value: string | undefined): boolean {
  const source = (value ?? "").trim().toLowerCase();
  return source === "sheets" || source === "sheet" || source === "google-sheets";
}

export function createAdapter(env: Env = process.env): MetricsAdapter {
  const source = (env.METRICS_SOURCE ?? "sample").trim().toLowerCase();
  if (source === "" || source === "sample") return createSampleAdapter();
  if (source === "json") {
    const url = env.METRICS_JSON_URL?.trim();
    if (!url) throw new Error("METRICS_SOURCE=json needs METRICS_JSON_URL.");
    return createJsonAdapter(url);
  }
  if (isSheetsSource(source)) return createSheetsAdapter(env);
  throw new Error(`Unknown METRICS_SOURCE "${source}". Use sample, json, or sheets.`);
}
