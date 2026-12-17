import { buildSampleRuns } from "@/lib/data/sample";
import type { MetricsAdapter } from "@/lib/data/types";

export function createSampleAdapter(): MetricsAdapter {
  return {
    source: {
      kind: "sample",
      label: "Sample data",
      detail:
        "These figures are simulated for the HVAC Digitals and Morosoft agents, so the report works before a live tracker is connected.",
    },
    async getRuns(now) {
      return buildSampleRuns(now);
    },
  };
}
