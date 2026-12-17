export interface ChartSeries {
  key: string;
  label: string;
  color: string;
  defaultOn?: boolean;
}

export const TREND_SERIES: ChartSeries[] = [
  { key: "leadsFound", label: "Leads found", color: "#c4552a", defaultOn: true },
  { key: "leadsScored", label: "Leads scored", color: "#9a6a4f", defaultOn: false },
  { key: "teardowns", label: "Teardowns", color: "#1f7a72", defaultOn: true },
  { key: "outreachSent", label: "Outreach sent", color: "#2c5f8a", defaultOn: true },
  { key: "replies", label: "Replies", color: "#5a7d1a", defaultOn: true },
  { key: "meetings", label: "Meetings", color: "#a16207", defaultOn: false },
  { key: "postsDrafted", label: "Posts drafted", color: "#8a4b32", defaultOn: false },
  { key: "postsPublished", label: "Posts published", color: "#57534e", defaultOn: false },
];

export const POST_SERIES: ChartSeries[] = [
  { key: "posts", label: "Posts", color: "#8a4b32", defaultOn: true },
];

export const ACTIVITY_SERIES: ChartSeries[] = [
  { key: "touches", label: "Date added", color: "#c4552a", defaultOn: true },
];

export const SENT_SERIES: ChartSeries[] = [
  { key: "sent", label: "Date sent", color: "#2c5f8a", defaultOn: true },
];

export const FUNNEL_SERIES: ChartSeries[] = TREND_SERIES.filter((series) =>
  ["leadsFound", "teardowns", "outreachSent", "replies", "meetings"].includes(series.key),
).map((series) => ({ ...series, defaultOn: true }));
