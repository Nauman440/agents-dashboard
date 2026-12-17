import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createAdapter } from "@/lib/data";
import { allocate } from "@/lib/data/numbers";
import { parseMetricsPayload, parseSheetValues } from "@/lib/data/parse";
import { buildReport } from "@/lib/data/report";
import { buildSampleRuns } from "@/lib/data/sample";
import { AGENT_IDS } from "@/lib/data/types";
import { startOfZonedDay, weekdayIndex, zonedParts } from "@/lib/time";

const SAMPLE_SOURCE = {
  kind: "sample" as const,
  label: "Sample data",
  detail: "Simulated.",
};

function stageValues(now: Date, key: "today" | "7d" | "30d") {
  const runs = buildSampleRuns(now);
  const report = buildReport(runs, key, now, SAMPLE_SOURCE);
  return report.pipeline.stages.map((stage) => stage.value);
}

describe("sample report", () => {
  const moments = [
    new Date("2026-12-17T08:18:00.000Z"),
    new Date("2026-12-17T06:30:00.000Z"),
    new Date("2026-07-15T18:00:00.000Z"),
  ];

  for (const now of moments) {
    const stamp = now.toISOString();
    it(`keeps the funnel monotonic at ${stamp}`, () => {
      for (const key of ["today", "7d", "30d"] as const) {
        const values = stageValues(now, key);
        for (let index = 1; index < values.length; index += 1) {
          assert.ok(
            values[index] <= values[index - 1],
            `${key} stage ${index} (${values[index]}) exceeded stage ${index - 1} (${values[index - 1]})`,
          );
        }
      }
    });

    it(`covers every agent across 7 days at ${stamp}`, () => {
      const runs = buildSampleRuns(now);
      const report = buildReport(runs, "7d", now, SAMPLE_SOURCE);
      for (const id of AGENT_IDS) {
        const agent = report.agents.find((item) => item.id === id);
        assert.ok(agent, id);
        assert.ok(agent.runsInRange > 0, `${id} has no runs in the 7 day window`);
      }
      assert.equal(report.kpis[0].value >= report.kpis[1].value, true);
      assert.ok(report.pipeline.stages[2].value > 0);
      const ids = new Set(runs.map((run) => run.id));
      assert.equal(ids.size, runs.length);
      assert.ok(runs.every((run) => new Date(run.startedAt).getTime() <= now.getTime()));
      assert.ok(runs.some((run) => run.status === "failure"));
      assert.ok(runs.some((run) => run.status === "partial"));
    });
  }

  it("anchors Central time on a winter morning", () => {
    const now = new Date("2026-12-17T08:18:00.000Z");
    const parts = zonedParts(now);
    assert.equal(parts.day, 17);
    assert.equal(parts.hour, 2);
    assert.equal(parts.minute, 18);
    assert.equal(weekdayIndex(now), 4);
    assert.equal(startOfZonedDay(now).toISOString(), "2026-12-17T06:00:00.000Z");
  });

  it("labels the sample source", () => {
    const adapter = createAdapter({});
    assert.equal(adapter.source.kind, "sample");
    assert.match(adapter.source.label, /Sample/);
  });
});

describe("parsers", () => {
  it("allocates without passing a cap", () => {
    const parts = allocate(5, [2, 2, 2]);
    assert.deepEqual(parts.reduce((sum, value) => sum + value, 0), 5);
    assert.ok(parts.every((value, index) => value <= [2, 2, 2][index]));
    assert.deepEqual(allocate(0, [3, 1]), [0, 0]);
    assert.deepEqual(allocate(4, [0, 3]), [0, 3]);
  });

  it("reads a run log", () => {
    const runs = parseSheetValues([
      ["id", "agentId", "startedAt", "durationSec", "status", "title", "detail", "leadsFound", "leadsScored"],
      ["r1", "prospector", "2026-12-16T15:00:00Z", "180", "success", "HVAC sweep", "Wrote the rows.", "4", "3"],
    ]);
    assert.equal(runs.length, 1);
    assert.equal(runs[0].agentId, "prospector");
    assert.equal(runs[0].metrics.leadsFound, 4);
    assert.equal(runs[0].metrics.leadsScored, 3);
  });

  it("reads a lead tracker and keeps replies on one channel", () => {
    const runs = parseSheetValues([
      ["date", "business", "vertical", "score", "mobile", "social", "productFit", "teardown", "email", "linkedin", "reply", "meeting"],
      ["2026-12-16", "Summit Air Comfort", "hvac", "8", "yes", "https://instagram.com/summit", "high", "yes", "yes", "yes", "yes", "yes"],
      ["2026-12-16", "Oak & Ivory Dental", "dental", "4", "555-123-4567", "", "low", "no", "no", "no", "no", "no"],
    ]);
    const prospector = runs.filter((run) => run.agentId === "prospector");
    assert.equal(prospector.reduce((sum, run) => sum + (run.metrics.leadsFound ?? 0), 0), 2);
    const hvac = prospector.find((run) => run.vertical === "hvac");
    assert.equal(hvac?.metrics.mobileChecked, 1);
    assert.equal(hvac?.metrics.productFit, 1);
    const dental = prospector.find((run) => run.vertical === "dental");
    assert.equal(dental?.metrics.socialProfiles, undefined);
    assert.equal(dental?.metrics.productFit, undefined);
    const replies = runs.reduce((sum, run) => sum + (run.metrics.replies ?? 0), 0);
    const meetings = runs.reduce((sum, run) => sum + (run.metrics.meetings ?? 0), 0);
    assert.equal(replies, 1);
    assert.equal(meetings, 1);
    assert.equal(runs.find((run) => run.agentId === "auditor")?.metrics.teardowns, 1);
  });

  it("accepts a JSON object with runs and leads", () => {
    const runs = parseMetricsPayload({
      runs: [
        {
          id: "c1",
          agentId: "content-creator",
          startedAt: "2026-12-16T18:00:00Z",
          status: "success",
          title: "Draft · Morosoft",
          brand: "morosoft",
          metrics: { postsDrafted: 1 },
        },
      ],
      leads: [
        {
          date: "2026-12-16",
          business: "Harbor Breeze HVAC",
          vertical: "hvac",
          score: 6,
          teardown: "yes",
        },
      ],
    });
    assert.equal(runs.some((run) => run.agentId === "content-creator"), true);
    assert.equal(runs.some((run) => run.agentId === "prospector"), true);
    assert.equal(runs.some((run) => run.agentId === "auditor"), true);
  });

  it("rejects an unknown agent and a missing source setting", () => {
    assert.throws(() =>
      parseMetricsPayload([
        { agentId: "intern", startedAt: "2026-12-16T18:00:00Z", title: "Nope" },
      ]),
    );
    assert.throws(() => createAdapter({ METRICS_SOURCE: "json" }));
    assert.throws(() => createAdapter({ METRICS_SOURCE: "sheets", GOOGLE_SHEETS_ID: "abc123" }));
    assert.throws(() => createAdapter({ METRICS_SOURCE: "folder" }));
  });
});
