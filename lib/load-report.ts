import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { assertRequestAuth } from "@/lib/auth-request";
import { createAdapter, isSheetsSource } from "@/lib/data";
import { parseRangeKey } from "@/lib/data/range";
import { buildReport, type Report } from "@/lib/data/report";
import type { SheetSnapshot } from "@/lib/data/sheet-aggregate";
import { safeSheetError } from "@/lib/data/sheet-errors";
import { loadSheetSnapshot } from "@/lib/data/sheets";
import type { RangeKey } from "@/lib/data/types";

export type LoadedReport =
  | { ok: true; mode: "runs"; report: Report }
  | { ok: true; mode: "sheets"; snapshot: SheetSnapshot }
  | { ok: false; mode: "runs" | "sheets"; message: string; rangeKey: RangeKey };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function loadReport(
  searchParams: Promise<{ range?: string | string[]; agent?: string | string[] }>,
): Promise<LoadedReport> {
  await connection();
  await assertRequestAuth();
  const params = await searchParams;
  const now = new Date();
  const rangeKey = parseRangeKey(first(params.range));
  const sheets = isSheetsSource(process.env.METRICS_SOURCE);
  try {
    if (sheets) {
      const snapshot = await loadSheetSnapshot(process.env, rangeKey, now);
      return { ok: true, mode: "sheets", snapshot };
    }
    const adapter = createAdapter();
    const runs = await adapter.getRuns(now);
    return { ok: true, mode: "runs", report: buildReport(runs, rangeKey, now, adapter.source) };
  } catch (error) {
    unstable_rethrow(error);
    const message = sheets
      ? safeSheetError(error)
      : error instanceof Error
        ? error.message
        : "The metrics source failed.";
    return { ok: false, mode: sheets ? "sheets" : "runs", message, rangeKey };
  }
}

export function selectedAgent(value: string | string[] | undefined, fallback: string): string {
  const raw = first(value);
  return raw && raw.trim() ? raw : fallback;
}
