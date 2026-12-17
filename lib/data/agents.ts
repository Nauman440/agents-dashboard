import type { AgentDefinition } from "@/lib/data/types";

export const AGENTS: AgentDefinition[] = [
  {
    id: "prospector",
    name: "Prospector",
    role: "Lead finder",
    summary:
      "Finds HVAC contractors and independent dental practices, scores each one, and writes the row to the lead tracker.",
    checks: ["Lead score", "Mobile number", "Social profiles", "Product fit"],
    primaryKey: "leadsFound",
    primaryLabel: "Leads found",
    metrics: [
      { key: "leadsFound", label: "Leads found" },
      { key: "leadsScored", label: "Leads scored" },
      { key: "mobileChecked", label: "Mobile numbers" },
      { key: "socialProfiles", label: "Social profiles" },
      { key: "productFit", label: "Product fit" },
    ],
  },
  {
    id: "auditor",
    name: "Auditor",
    role: "Visibility teardowns",
    summary: "Writes a one-page Google visibility teardown for an HVAC or dental lead.",
    checks: ["Maps pack", "Reviews", "Website"],
    primaryKey: "teardowns",
    primaryLabel: "Teardowns",
    metrics: [{ key: "teardowns", label: "Teardowns made" }],
  },
  {
    id: "outreach",
    name: "Outreach",
    role: "Email",
    summary: "Sends email to leads that already have a teardown.",
    checks: ["Sends", "Replies", "Meetings"],
    primaryKey: "emailsSent",
    primaryLabel: "Emails sent",
    metrics: [
      { key: "emailsSent", label: "Emails sent" },
      { key: "replies", label: "Replies" },
      { key: "meetings", label: "Meetings" },
    ],
  },
  {
    id: "linkedin-outreach",
    name: "LinkedIn Outreach",
    role: "LinkedIn",
    summary: "Works the same leads on LinkedIn after the teardown is done.",
    checks: ["Notes sent", "Replies", "Meetings"],
    primaryKey: "linkedinSent",
    primaryLabel: "Notes sent",
    metrics: [
      { key: "linkedinSent", label: "Notes sent" },
      { key: "replies", label: "Replies" },
      { key: "meetings", label: "Meetings" },
    ],
  },
  {
    id: "content-creator",
    name: "Content Creator",
    role: "Social posts",
    summary:
      "Drafts LinkedIn and Instagram posts, plus images, for HVAC Digitals, Morosoft, and Nauman's personal profile.",
    checks: ["HVAC Digitals", "Morosoft", "Personal"],
    primaryKey: "postsDrafted",
    primaryLabel: "Drafts",
    metrics: [
      { key: "postsDrafted", label: "Posts drafted" },
      { key: "postsPublished", label: "Posts published" },
    ],
  },
  {
    id: "instagram-hvac",
    name: "Instagram HVAC",
    role: "Instagram lookups",
    summary: "Looks up HVAC businesses on Instagram, sends outreach, and logs reels.",
    checks: ["Profile lookups", "DMs", "Reels"],
    primaryKey: "instagramLookups",
    primaryLabel: "Profiles checked",
    metrics: [
      { key: "instagramLookups", label: "Profiles checked" },
      { key: "instagramOutreach", label: "DMs sent" },
      { key: "reels", label: "Reels logged" },
      { key: "replies", label: "Replies" },
    ],
  },
  {
    id: "rocket",
    name: "Rocket",
    role: "General work",
    summary: "Picks up one-off jobs that do not belong to a specialist agent.",
    checks: ["Tracker cleanup", "Notes", "Follow-ups"],
    primaryKey: "tasksCompleted",
    primaryLabel: "Tasks done",
    metrics: [{ key: "tasksCompleted", label: "Tasks completed" }],
  },
  {
    id: "developer",
    name: "Developer",
    role: "Tools and code",
    summary: "Builds the internal tools and fixes the other agents run on.",
    checks: ["Scoring", "Teardown pages", "Tracker"],
    primaryKey: "changesShipped",
    primaryLabel: "Changes shipped",
    metrics: [{ key: "changesShipped", label: "Changes shipped" }],
  },
];

export function agentById(id: string): AgentDefinition | undefined {
  return AGENTS.find((agent) => agent.id === id);
}
