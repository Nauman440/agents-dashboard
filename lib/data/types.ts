export const METRIC_KEYS = [
  "leadsFound",
  "leadsScored",
  "mobileChecked",
  "socialProfiles",
  "productFit",
  "teardowns",
  "emailsSent",
  "linkedinSent",
  "instagramLookups",
  "instagramOutreach",
  "reels",
  "replies",
  "meetings",
  "postsDrafted",
  "postsPublished",
  "tasksCompleted",
  "changesShipped",
] as const;

export type MetricKey = (typeof METRIC_KEYS)[number];

export const AGENT_IDS = [
  "prospector",
  "auditor",
  "outreach",
  "linkedin-outreach",
  "content-creator",
  "instagram-hvac",
  "rocket",
  "developer",
] as const;

export type AgentId = (typeof AGENT_IDS)[number];

export type RunStatus = "success" | "failure" | "partial";

export type Vertical = "hvac" | "dental";

export type Brand = "hvac-digitals" | "morosoft" | "personal";

export type RangeKey = "today" | "7d" | "30d";

export interface AgentRun {
  id: string;
  agentId: AgentId;
  startedAt: string;
  durationSec: number;
  status: RunStatus;
  title: string;
  detail: string;
  metrics: Partial<Record<MetricKey, number>>;
  vertical?: Vertical;
  brand?: Brand;
}

export interface DataSourceInfo {
  kind: "sample" | "json" | "sheets";
  label: string;
  detail: string;
}

export interface MetricsAdapter {
  source: DataSourceInfo;
  getRuns(now: Date): Promise<AgentRun[]>;
}

export type Env = Record<string, string | undefined>;

export interface AgentDefinition {
  id: AgentId;
  name: string;
  role: string;
  summary: string;
  checks: string[];
  primaryKey: MetricKey | "outreachSent";
  primaryLabel: string;
  metrics: { key: MetricKey | "outreachSent"; label: string }[];
}

export function isAgentId(value: string): value is AgentId {
  return (AGENT_IDS as readonly string[]).includes(value);
}

export function isMetricKey(value: string): value is MetricKey {
  return (METRIC_KEYS as readonly string[]).includes(value);
}
