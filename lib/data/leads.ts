import { previewNames } from "@/lib/format";
import { dayKey } from "@/lib/time";
import type { AgentRun, MetricKey, Vertical } from "@/lib/data/types";

export interface TrackerLead {
  at: Date;
  business: string;
  vertical: Vertical;
  scored: boolean;
  mobile: boolean;
  social: boolean;
  fit: boolean;
  teardown: boolean;
  email: boolean;
  linkedin: boolean;
  instagram: boolean;
  reply: boolean;
  meeting: boolean;
}

function positive(metrics: Partial<Record<MetricKey, number>>): Partial<Record<MetricKey, number>> {
  const out: Partial<Record<MetricKey, number>> = {};
  for (const [key, value] of Object.entries(metrics) as [MetricKey, number][]) {
    if (value > 0) out[key] = value;
  }
  return out;
}

function count(rows: TrackerLead[], predicate: (lead: TrackerLead) => boolean): number {
  return rows.filter(predicate).length;
}

type Channel = "email" | "linkedin" | "instagram";

function channelFor(lead: TrackerLead): Channel {
  if (lead.email) return "email";
  if (lead.linkedin) return "linkedin";
  if (lead.instagram) return "instagram";
  return "email";
}

export function leadsToRuns(leads: TrackerLead[]): AgentRun[] {
  const byDay = new Map<string, TrackerLead[]>();
  for (const lead of leads) {
    const key = dayKey(lead.at);
    const group = byDay.get(key) ?? [];
    group.push(lead);
    byDay.set(key, group);
  }

  const runs: AgentRun[] = [];
  for (const [day, rows] of byDay) {
    for (const vertical of ["hvac", "dental"] as const) {
      const slice = rows.filter((lead) => lead.vertical === vertical);
      if (slice.length === 0) continue;
      const earliest = slice.reduce((min, lead) => (lead.at < min ? lead.at : min), slice[0].at);
      runs.push({
        id: `leads-prospector-${vertical}-${day}`,
        agentId: "prospector",
        startedAt: earliest.toISOString(),
        durationSec: 0,
        status: "success",
        title: `${slice.length} ${vertical === "hvac" ? "HVAC" : "dental"} leads`,
        detail: `From the lead tracker: ${previewNames(slice.map((lead) => lead.business))}.`,
        vertical,
        metrics: positive({
          leadsFound: slice.length,
          leadsScored: count(slice, (lead) => lead.scored),
          mobileChecked: count(slice, (lead) => lead.mobile),
          socialProfiles: count(slice, (lead) => lead.social),
          productFit: count(slice, (lead) => lead.fit),
        }),
      });

      const teardowns = slice.filter((lead) => lead.teardown);
      if (teardowns.length > 0) {
        runs.push({
          id: `leads-auditor-${vertical}-${day}`,
          agentId: "auditor",
          startedAt: earliest.toISOString(),
          durationSec: 0,
          status: "success",
          title:
            teardowns.length === 1
              ? `Teardown · ${teardowns[0].business}`
              : `Teardowns · ${teardowns.length}`,
          detail: `One-page Google visibility notes for ${previewNames(teardowns.map((lead) => lead.business))}.`,
          vertical,
          metrics: { teardowns: teardowns.length },
        });
      }
    }

    const channels: { id: Channel; agentId: AgentRun["agentId"]; metric: MetricKey; noun: string }[] = [
      { id: "email", agentId: "outreach", metric: "emailsSent", noun: "emails" },
      { id: "linkedin", agentId: "linkedin-outreach", metric: "linkedinSent", noun: "LinkedIn notes" },
      { id: "instagram", agentId: "instagram-hvac", metric: "instagramOutreach", noun: "Instagram DMs" },
    ];

    for (const channel of channels) {
      const sent = rows.filter((lead) => {
        if (channel.id === "email") return lead.email;
        if (channel.id === "linkedin") return lead.linkedin;
        return lead.instagram;
      });
      const replies = rows.filter((lead) => lead.reply && channelFor(lead) === channel.id);
      const meetings = rows.filter((lead) => lead.meeting && channelFor(lead) === channel.id);
      if (sent.length === 0 && replies.length === 0 && meetings.length === 0) continue;
      const stamp = (sent[0] ?? replies[0] ?? meetings[0]).at;
      const metrics: Partial<Record<MetricKey, number>> = {
        [channel.metric]: sent.length,
        replies: replies.length,
        meetings: meetings.length,
      };
      runs.push({
        id: `leads-${channel.id}-${day}`,
        agentId: channel.agentId,
        startedAt: stamp.toISOString(),
        durationSec: 0,
        status: "success",
        title: `${sent.length} ${channel.noun}`,
        detail: `From the lead tracker: ${previewNames(sent.map((lead) => lead.business))}. ${replies.length} replies, ${meetings.length} meetings.`,
        metrics: positive(metrics),
      });
    }
  }

  return runs;
}
