import { parseMetricsPayload } from "@/lib/data/parse";
import type { MetricsAdapter } from "@/lib/data/types";

export function createJsonAdapter(url: string): MetricsAdapter {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new Error(`METRICS_JSON_URL is not a valid URL.`);
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("METRICS_JSON_URL must start with http:// or https://.");
  }
  const location = `${parsed.host}${parsed.pathname}`;
  return {
    source: {
      kind: "json",
      label: "JSON endpoint",
      detail: `Reading runs from ${location}.`,
    },
    async getRuns() {
      const response = await fetch(parsed, { cache: "no-store" });
      if (!response.ok) {
        throw new Error(`Metrics JSON request failed (${response.status}) from ${location}.`);
      }
      try {
        return parseMetricsPayload(await response.json());
      } catch (error) {
        if (error instanceof Error && error.message.startsWith("Metrics")) throw error;
        if (error instanceof SyntaxError) throw new Error(`Metrics JSON from ${location} was not valid JSON.`);
        throw error;
      }
    },
  };
}
