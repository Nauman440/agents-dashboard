/**
 * Verified headers for the private workbook. Matching ignores case, spaces, and punctuation.
 * A header is read only if it is listed in a *_READ array. Everything in *_IGNORED stays on the server
 * and is never copied into the aggregate. Edit this file when a column is renamed.
 */

export const SHEET_TABS = {
  hvacLeads: "HVAC_Leads",
  dentalLeads: "Dental_Leads",
  email: "Email_Queue",
  social: "Social_Queue",
  content: "Content_Queue",
  clients: "Clients",
  websiteTrack: "Website_Track",
  pipeline: "Pipeline",
} as const;

export const TAB_ORDER = [
  SHEET_TABS.hvacLeads,
  SHEET_TABS.dentalLeads,
  SHEET_TABS.email,
  SHEET_TABS.social,
  SHEET_TABS.content,
  SHEET_TABS.clients,
  SHEET_TABS.websiteTrack,
  SHEET_TABS.pipeline,
] as const;

export const NO_DATE_COLUMN_NOTE = "no date column in sheet yet";
export const NO_DATA_NOTE = "no data yet";

export const FIT_LABELS = ["Rebuild", "Retainer", "Tool", "Manual"] as const;
export type FitLabel = (typeof FIT_LABELS)[number] | "Unknown";

export const SCORE_BANDS = [
  { label: "<=4", matches: (score: number) => score <= 4 },
  { label: "5-6", matches: (score: number) => score > 4 && score <= 6 },
  { label: "7-8", matches: (score: number) => score > 6 && score <= 8 },
  { label: ">=9", matches: (score: number) => score > 8 },
] as const;

export const SENT_TOKENS = ["sent"] as const;

export const LEAD_HEADERS = [
  "Lead ID",
  "Business name",
  "Owner name",
  "Email",
  "Phone",
  "Website",
  "City",
  "State",
  "Reviews",
  "Rating",
  "Maps rank",
  "Runs ads",
  "Site issues",
  "Score",
  "Score reason",
  "Teardown link",
  "First line",
  "Status",
  "Last touch",
  "Next step",
  "Rep",
  "LinkedIn URL",
  "Facebook page",
  "Facebook last post",
  "Instagram account",
  "Instagram last post",
  "Best social channel",
  "Platform",
  "Locations",
  "Fit",
  "Offer",
  "Platform evidence (fetched 15 Dec 2026)",
  "Locations source",
  "Visibility score",
  "Email verified",
  "Date added",
] as const;

export const DATE_ADDED_ALIASES = ["Date added", "date added", "added", "created", "date created", "date found"] as const;

export const LEAD_READ = [
  "State",
  "Runs ads",
  "Score",
  "Teardown link",
  "Status",
  "Best social channel",
  "Fit",
  "Visibility score",
  "Email verified",
  "Date added",
] as const;

export const EMAIL_HEADERS = [
  "Lead ID",
  "Business",
  "Email",
  "Email verified",
  "Fit",
  "Subject 1",
  "Email 1",
  "Subject 2",
  "Email 2",
  "Subject 3",
  "Email 3",
  "Subject 4",
  "Email 4",
  "Approved (Yes/No)",
  "Notes",
] as const;

export const EMAIL_READ = ["Email verified", "Fit", "Approved (Yes/No)"] as const;

export const SOCIAL_HEADERS = [
  "Lead ID",
  "Business name",
  "Owner name",
  "Channel",
  "Profile URL",
  "Connection note",
  "Message 1",
  "Message 2",
  "Status",
  "Date sent",
] as const;

export const SOCIAL_READ = ["Channel", "Status", "Date sent"] as const;

export const CONTENT_HEADERS = [
  "Date",
  "Platform",
  "Account",
  "Post type",
  "Post text or slides",
  "Caption",
  "Hashtags",
  "Image file or Canva spec",
  "Approved (Yes/No)",
  "Notes",
] as const;

export const CONTENT_READ = ["Date", "Platform", "Account", "Post type", "Approved (Yes/No)"] as const;

export const CLIENT_HEADERS = ["Business name", "Domain", "Email", "Phone", "Reason"] as const;

export const AGENT_SHEETS: Record<string, { label: string; empty: boolean }> = {
  prospector: { label: "HVAC_Leads and Dental_Leads", empty: false },
  auditor: { label: "teardown fields on HVAC_Leads and Dental_Leads", empty: false },
  outreach: { label: "Email_Queue", empty: false },
  "linkedin-outreach": { label: "Social_Queue", empty: false },
  "instagram-hvac": { label: "Social_Queue", empty: false },
  "content-creator": { label: "Content_Queue", empty: false },
  rocket: { label: "", empty: true },
  developer: { label: "", empty: true },
};

export function normHeader(value: string): string {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

export function findHeader(headers: string[], aliases: readonly string[]): number {
  const wanted = new Set(aliases.map(normHeader));
  for (let index = 0; index < headers.length; index += 1) {
    if (wanted.has(normHeader(headers[index] ?? ""))) return index;
  }
  return -1;
}

export function sheetRanges(): string[] {
  return TAB_ORDER.map((tab) => `'${tab.replace(/'/g, "''")}'!A1:ZZ`);
}

export function scoreBand(score: number): string {
  return SCORE_BANDS.find((band) => band.matches(score))?.label ?? ">=9";
}

export function normalizeFit(raw: string): FitLabel {
  const value = raw.trim().toLowerCase();
  if (!value) return "Unknown";
  for (const fit of FIT_LABELS) {
    const token = fit.toLowerCase();
    if (
      value === token ||
      value.startsWith(`${token} `) ||
      value.startsWith(`${token}-`) ||
      value.startsWith(`${token}:`)
    ) {
      return fit;
    }
  }
  return "Unknown";
}

const STATE_NAMES: [string, string][] = [
  ["AL", "Alabama"],
  ["AK", "Alaska"],
  ["AZ", "Arizona"],
  ["AR", "Arkansas"],
  ["CA", "California"],
  ["CO", "Colorado"],
  ["CT", "Connecticut"],
  ["DE", "Delaware"],
  ["DC", "District of Columbia"],
  ["FL", "Florida"],
  ["GA", "Georgia"],
  ["HI", "Hawaii"],
  ["ID", "Idaho"],
  ["IL", "Illinois"],
  ["IN", "Indiana"],
  ["IA", "Iowa"],
  ["KS", "Kansas"],
  ["KY", "Kentucky"],
  ["LA", "Louisiana"],
  ["ME", "Maine"],
  ["MD", "Maryland"],
  ["MA", "Massachusetts"],
  ["MI", "Michigan"],
  ["MN", "Minnesota"],
  ["MS", "Mississippi"],
  ["MO", "Missouri"],
  ["MT", "Montana"],
  ["NE", "Nebraska"],
  ["NV", "Nevada"],
  ["NH", "New Hampshire"],
  ["NJ", "New Jersey"],
  ["NM", "New Mexico"],
  ["NY", "New York"],
  ["NC", "North Carolina"],
  ["ND", "North Dakota"],
  ["OH", "Ohio"],
  ["OK", "Oklahoma"],
  ["OR", "Oregon"],
  ["PA", "Pennsylvania"],
  ["RI", "Rhode Island"],
  ["SC", "South Carolina"],
  ["SD", "South Dakota"],
  ["TN", "Tennessee"],
  ["TX", "Texas"],
  ["UT", "Utah"],
  ["VT", "Vermont"],
  ["VA", "Virginia"],
  ["WA", "Washington"],
  ["WV", "West Virginia"],
  ["WI", "Wisconsin"],
  ["WY", "Wyoming"],
];

const STATE_BY_KEY = new Map<string, string>();
for (const [abbr, name] of STATE_NAMES) {
  STATE_BY_KEY.set(abbr.toLowerCase(), abbr);
  STATE_BY_KEY.set(name.toLowerCase(), abbr);
}

export function normalizeState(raw: string): string {
  const value = raw.trim().toLowerCase().replace(/\./g, "");
  if (!value || ["unknown", "n/a", "na", "none", "-", "null"].includes(value)) return "Unknown";
  return STATE_BY_KEY.get(value) ?? "Other";
}
