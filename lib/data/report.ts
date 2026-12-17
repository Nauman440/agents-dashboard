import { AGENTS, agentById } from "@/lib/data/agents";
import { bucketsFor, inWindow, resolveRange, type Bucket } from "@/lib/data/range";
import type {
  AgentId,
  AgentRun,
  Brand,
  DataSourceInfo,
  MetricKey,
  RangeKey,
  RunStatus,
  Vertical,
} from "@/lib/data/types";

export interface TrendPoint {
  label: string;
  iso: string;
  leadsFound: number;
  leadsScored: number;
  teardowns: number;
  outreachSent: number;
  replies: number;
  meetings: number;
  postsDrafted: number;
  postsPublished: number;
}

export type TrendKey = keyof Omit<TrendPoint, "label" | "iso">;

export interface ActivityItem {
  id: string;
  agentId: AgentId;
  agentName: string;
  startedAt: string;
  status: RunStatus;
  title: string;
  detail: string;
  durationSec: number;
  output: string;
}

export interface MetricTotal {
  key: string;
  label: string;
  value: number;
}

export interface AgentSummary {
  id: AgentId;
  name: string;
  role: string;
  summary: string;
  checks: string[];
  primaryLabel: string;
  runsInRange: number;
  success: number;
  partial: number;
  failure: number;
  lastRun: ActivityItem | null;
  lastRunEver: ActivityItem | null;
  metrics: MetricTotal[];
  series: { label: string; value: number }[];
  recent: ActivityItem[];
  brands: { label: string; value: number }[];
}

export interface PipelineStage {
  key: string;
  label: string;
  description: string;
  value: number;
  previous: number;
}

export interface Split {
  label: string;
  value: number;
}

export interface Report {
  source: DataSourceInfo;
  range: {
    key: RangeKey;
    label: string;
    compareLabel: string;
    spanLabel: string;
    bucketUnit: "hour" | "day";
    asOf: string;
  };
  kpis: {
    key: TrendKey;
    label: string;
    hint: string;
    value: number;
    previous: number;
    spark: number[];
  }[];
  trend: TrendPoint[];
  recent: ActivityItem[];
  agents: AgentSummary[];
  pipeline: {
    stages: PipelineStage[];
    verticals: Split[];
    channels: Split[];
  };
}

const KPI_DEFS: { key: TrendKey; label: string; hint: string }[] = [
  { key: "leadsFound", label: "Leads found", hint: "New rows in the lead tracker" },
  { key: "leadsScored", label: "Leads scored", hint: "Scored for mobile, social, and fit" },
  { key: "teardowns", label: "Teardowns made", hint: "One-page Google visibility notes" },
  { key: "outreachSent", label: "Outreach sent", hint: "Email, LinkedIn, and Instagram" },
  { key: "replies", label: "Replies", hint: "Replies on those sends" },
  { key: "meetings", label: "Meetings", hint: "Booked from replies" },
  { key: "postsDrafted", label: "Posts drafted", hint: "LinkedIn and Instagram drafts" },
  { key: "postsPublished", label: "Posts published", hint: "Drafts that went out" },
];

const BRAND_LABEL: Record<Brand, string> = {
  "hvac-digitals": "HVAC Digitals",
  morosoft: "Morosoft",
  personal: "Nauman",
};

function outreachOf(run: AgentRun): number {
  return (run.metrics.emailsSent ?? 0) + (run.metrics.linkedinSent ?? 0) + (run.metrics.instagramOutreach ?? 0);
}

function metricOf(run: AgentRun, key: TrendKey | MetricKey | "outreachSent"): number {
  if (key === "outreachSent") return outreachOf(run);
  return run.metrics[key] ?? 0;
}

function pointFrom(label: string, iso: string, runs: AgentRun[]): TrendPoint {
  const sum = (key: TrendKey) => runs.reduce((total, run) => total + metricOf(run, key), 0);
  return {
    label,
    iso,
    leadsFound: sum("leadsFound"),
    leadsScored: sum("leadsScored"),
    teardowns: sum("teardowns"),
    outreachSent: sum("outreachSent"),
    replies: sum("replies"),
    meetings: sum("meetings"),
    postsDrafted: sum("postsDrafted"),
    postsPublished: sum("postsPublished"),
  };
}

function runsInBucket(runs: AgentRun[], bucket: Bucket, isLast: boolean): AgentRun[] {
  return runs.filter((run) => inWindow(run.startedAt, bucket.start, bucket.end, isLast));
}

function outputOf(run: AgentRun): string {
  if (run.status === "failure") return "Failed";
  const parts: string[] = [];
  const fields: [MetricKey, string, string][] = [
    ["leadsFound", "lead", "leads"],
    ["leadsScored", "scored", "scored"],
    ["teardowns", "teardown", "teardowns"],
    ["emailsSent", "email", "emails"],
    ["linkedinSent", "LinkedIn note", "LinkedIn notes"],
    ["instagramOutreach", "DM", "DMs"],
    ["instagramLookups", "lookup", "lookups"],
    ["reels", "reel", "reels"],
    ["replies", "reply", "replies"],
    ["meetings", "meeting", "meetings"],
    ["postsDrafted", "draft", "drafts"],
    ["postsPublished", "published", "published"],
    ["tasksCompleted", "task", "tasks"],
    ["changesShipped", "change", "changes"],
  ];
  for (const [key, singular, plural] of fields) {
    const value = run.metrics[key];
    if (value) parts.push(`${value} ${value === 1 ? singular : plural}`);
  }
  if (parts.length === 0) return run.status === "partial" ? "Partial" : "No countable output";
  return parts.slice(0, 3).join(" · ");
}

function toActivity(run: AgentRun): ActivityItem {
  return {
    id: run.id,
    agentId: run.agentId,
    agentName: agentById(run.agentId)?.name ?? run.agentId,
    startedAt: run.startedAt,
    status: run.status,
    title: run.title,
    detail: run.detail,
    durationSec: run.durationSec,
    output: outputOf(run),
  };
}

function sumKey(runs: AgentRun[], key: TrendKey): number {
  return runs.reduce((total, run) => total + metricOf(run, key), 0);
}

export function buildReport(runs: AgentRun[], rangeKey: RangeKey, now: Date, source: DataSourceInfo): Report {
  const range = resolveRange(rangeKey, now);
  const current = runs.filter((run) => inWindow(run.startedAt, range.start, range.end, true));
  const previous = runs.filter((run) => inWindow(run.startedAt, range.previousStart, range.previousEnd, false));
  const buckets = bucketsFor(range, now);
  const trend = buckets.map((bucket, index) =>
    pointFrom(bucket.label, bucket.iso, runsInBucket(current, bucket, index === buckets.length - 1)),
  );
  const recent = [...current].sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 8).map(toActivity);

  const agents: AgentSummary[] = AGENTS.map((agent) => {
    const inRange = current.filter((run) => run.agentId === agent.id);
    const ever = runs.filter((run) => run.agentId === agent.id);
    const sorted = [...inRange].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    const everSorted = [...ever].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
    const brands = (["hvac-digitals", "morosoft", "personal"] as const)
      .map((brand) => ({
        label: BRAND_LABEL[brand],
        value: inRange
          .filter((run) => run.brand === brand)
          .reduce((total, run) => total + (run.metrics.postsDrafted ?? 0), 0),
      }))
      .filter((item) => item.value > 0);

    return {
      id: agent.id,
      name: agent.name,
      role: agent.role,
      summary: agent.summary,
      checks: agent.checks,
      primaryLabel: agent.primaryLabel,
      runsInRange: inRange.length,
      success: inRange.filter((run) => run.status === "success").length,
      partial: inRange.filter((run) => run.status === "partial").length,
      failure: inRange.filter((run) => run.status === "failure").length,
      lastRun: sorted[0] ? toActivity(sorted[0]) : null,
      lastRunEver: everSorted[0] ? toActivity(everSorted[0]) : null,
      metrics: agent.metrics.map((metric) => ({
        key: metric.key,
        label: metric.label,
        value: inRange.reduce((total, run) => total + metricOf(run, metric.key), 0),
      })),
      series: buckets.map((bucket, index) => ({
        label: bucket.label,
        value: runsInBucket(inRange, bucket, index === buckets.length - 1).reduce(
          (total, run) => total + metricOf(run, agent.primaryKey),
          0,
        ),
      })),
      recent: sorted.slice(0, 20).map(toActivity),
      brands,
    };
  });

  const verticalOf = (vertical: Vertical) =>
    current
      .filter((run) => run.vertical === vertical)
      .reduce((total, run) => total + (run.metrics.leadsFound ?? 0), 0);
  const unspecified = current
    .filter((run) => !run.vertical)
    .reduce((total, run) => total + (run.metrics.leadsFound ?? 0), 0);
  const verticals: Split[] = [
    { label: "HVAC", value: verticalOf("hvac") },
    { label: "Dental", value: verticalOf("dental") },
  ];
  if (unspecified > 0) verticals.push({ label: "Unspecified", value: unspecified });

  const stages: PipelineStage[] = [
    {
      key: "leadsFound",
      label: "Leads found",
      description: "Prospector wrote a row to the lead tracker.",
      value: sumKey(current, "leadsFound"),
      previous: sumKey(previous, "leadsFound"),
    },
    {
      key: "teardowns",
      label: "Teardowns",
      description: "Auditor delivered a one-page Google visibility teardown.",
      value: sumKey(current, "teardowns"),
      previous: sumKey(previous, "teardowns"),
    },
    {
      key: "outreachSent",
      label: "Outreach sent",
      description: "An email, LinkedIn note, or Instagram DM went out.",
      value: sumKey(current, "outreachSent"),
      previous: sumKey(previous, "outreachSent"),
    },
    {
      key: "replies",
      label: "Replies",
      description: "A lead replied on one of those channels.",
      value: sumKey(current, "replies"),
      previous: sumKey(previous, "replies"),
    },
    {
      key: "meetings",
      label: "Meetings",
      description: "A reply turned into a booked meeting.",
      value: sumKey(current, "meetings"),
      previous: sumKey(previous, "meetings"),
    },
  ];

  return {
    source,
    range: {
      key: range.key,
      label: range.label,
      compareLabel: range.compareLabel,
      spanLabel: range.spanLabel,
      bucketUnit: range.bucketUnit,
      asOf: now.toISOString(),
    },
    kpis: KPI_DEFS.map((kpi) => ({
      ...kpi,
      value: sumKey(current, kpi.key),
      previous: sumKey(previous, kpi.key),
      spark: trend.map((point) => point[kpi.key]),
    })),
    trend,
    recent,
    agents,
    pipeline: {
      stages,
      verticals,
      channels: [
        { label: "Email", value: current.reduce((total, run) => total + (run.metrics.emailsSent ?? 0), 0) },
        { label: "LinkedIn", value: current.reduce((total, run) => total + (run.metrics.linkedinSent ?? 0), 0) },
        {
          label: "Instagram",
          value: current.reduce((total, run) => total + (run.metrics.instagramOutreach ?? 0), 0),
        },
      ],
    },
  };
}
