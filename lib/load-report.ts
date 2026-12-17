import { connection } from "next/server";
import { createAdapter } from "@/lib/data";
import { parseRangeKey } from "@/lib/data/range";
import { buildReport, type Report } from "@/lib/data/report";

export type LoadedReport =
  | { ok: true; report: Report }
  | { ok: false; message: string; rangeKey: ReturnType<typeof parseRangeKey> };

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function loadReport(
  searchParams: Promise<{ range?: string | string[]; agent?: string | string[] }>,
): Promise<LoadedReport> {
  await connection();
  const params = await searchParams;
  const now = new Date();
  const rangeKey = parseRangeKey(first(params.range));
  try {
    const adapter = createAdapter();
    const runs = await adapter.getRuns(now);
    return { ok: true, report: buildReport(runs, rangeKey, now, adapter.source) };
  } catch (error) {
    const message = error instanceof Error ? error.message : "The metrics source failed.";
    return { ok: false, message, rangeKey };
  }
}

export function selectedAgent(value: string | string[] | undefined, fallback: string): string {
  const raw = first(value);
  return raw && raw.trim() ? raw : fallback;
}
