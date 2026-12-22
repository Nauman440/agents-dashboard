import { parseSheetDate } from "@/lib/data/sheet-aggregate";
import { asHttpUrl, type LeadDetail } from "@/lib/data/lead-list";
import { findHeader } from "@/lib/data/sheet-config";
import { OWNER_TIME_ZONE, startOfZonedDay } from "@/lib/time";

export type SocialStage = "ready" | "sent" | "replied" | "not-interested" | "done" | "other";
export type QueueChannel = "facebook" | "linkedin" | "other";

export interface SocialItem {
  business: string;
  owner: string;
  channel: QueueChannel;
  channelLabel: string;
  profileUrl: string | null;
  connectionNote: string;
  message1: string;
  message2: string;
  stage: SocialStage;
  stageLabel: string;
  sentAt: string | null;
  nextStep: string;
  leadNiche: "HVAC" | "Dental" | null;
  leadName: string;
}

export type SocialNiche = "all" | "hvac" | "dental";

export interface SocialQuery {
  stage: SocialStage | "all";
  channel: QueueChannel | "all";
  niche: SocialNiche;
  q: string;
}

export interface PreparedQueue {
  query: SocialQuery;
  total: number;
  nicheTotal: number;
  shown: SocialItem[];
  summary: string;
  nicheCounts: { niche: SocialNiche; label: string; detail?: string; count: number }[];
  stageCounts: { stage: SocialStage; label: string; count: number }[];
  channelCounts: { channel: "all" | QueueChannel; label: string; count: number }[];
  asOf: string;
}

const STAGE_ORDER: { stage: SocialStage; label: string }[] = [
  { stage: "ready", label: "Ready to send" },
  { stage: "sent", label: "Sent, waiting for reply" },
  { stage: "replied", label: "Replied" },
  { stage: "not-interested", label: "Not interested" },
  { stage: "done", label: "Done" },
];

function cell(row: string[], index: number): string {
  if (index < 0) return "";
  return (row[index] ?? "").trim();
}

function isBlank(row: string[]): boolean {
  return row.every((value) => (value ?? "").trim() === "");
}

function dayDiff(iso: string, now: Date): number {
  return Math.round(
    (startOfZonedDay(now, OWNER_TIME_ZONE).getTime() - startOfZonedDay(new Date(iso), OWNER_TIME_ZONE).getTime()) /
      86400000,
  );
}

export function sentPhrase(iso: string | null, now: Date): string | null {
  if (!iso) return null;
  const diff = dayDiff(iso, now);
  if (diff <= 0) return "Sent today";
  if (diff === 1) return "Sent yesterday";
  return `Sent ${diff} days ago`;
}

export function classifyStage(status: string, sentAt: string | null): { stage: SocialStage; label: string } {
  const value = status.trim().toLowerCase();
  if (!value) {
    return sentAt ? { stage: "sent", label: "Sent, waiting for reply" } : { stage: "ready", label: "Ready to send" };
  }
  if (/\b(replied|reply|responded|response)\b/.test(value) && !/no reply|no response/.test(value)) {
    return { stage: "replied", label: "Replied" };
  }
  if (/\b(booked|meeting|call booked|done|complete|completed|closed)\b/.test(value)) {
    return { stage: "done", label: "Done" };
  }
  if (/\b(declined|not interested|rejected|unsubscribed|no thanks)\b/.test(value)) {
    return { stage: "not-interested", label: "Not interested" };
  }
  if (/\b(sent|connected|accepted|delivered|no reply|no response)\b/.test(value)) {
    return { stage: "sent", label: "Sent, waiting for reply" };
  }
  return { stage: "other", label: status.trim().replace(/\s+/g, " ") };
}

export function nextStepFor(stage: SocialStage, channel: QueueChannel, status: string): string {
  const value = status.trim().toLowerCase();
  if (stage === "ready") {
    return channel === "linkedin"
      ? "Send the connection request, then the first message."
      : "Send the first message.";
  }
  if (stage === "sent") {
    if (/no reply|no response/.test(value)) return "No reply yet. Send the follow-up message.";
    if (/\b(connected|accepted)\b/.test(value)) return "They connected. Send the first message if you have not yet.";
    return "Wait for a reply, then send the follow-up message.";
  }
  if (stage === "replied") return "They replied. Answer them, or book a call.";
  if (stage === "not-interested") return "Leave this one. They are not interested.";
  if (stage === "done") return "Nothing else to do on this message.";
  return "Read the status, then decide whether to send the next message.";
}

function nicheWord(niche: SocialNiche): string {
  if (niche === "hvac") return "HVAC ";
  if (niche === "dental") return "dental ";
  return "";
}

export function queueSummary(items: SocialItem[], niche: SocialNiche = "all"): string {
  if (items.length === 0) {
    if (niche === "hvac") return "No HVAC messages yet.";
    if (niche === "dental") return "No dental messages yet.";
    return "No social messages yet.";
  }
  const ready = items.filter((item) => item.stage === "ready").length;
  const kind = nicheWord(niche);
  if (ready === items.length) {
    return `${ready} ${kind}${ready === 1 ? "message" : "messages"} ready, none sent yet.`;
  }
  const parts: string[] = [];
  const sent = items.filter((item) => item.stage === "sent").length;
  const replied = items.filter((item) => item.stage === "replied").length;
  const skipped = items.filter((item) => item.stage === "not-interested").length;
  const done = items.filter((item) => item.stage === "done").length;
  if (ready) parts.push(`${ready} ready to send`);
  if (sent) parts.push(`${sent} sent and waiting`);
  if (replied) parts.push(`${replied} replied`);
  if (skipped) parts.push(`${skipped} not interested`);
  if (done) parts.push(`${done} done`);
  const other = items.length - ready - sent - replied - skipped - done;
  if (other) parts.push(`${other} with another status`);
  const sentence = `${parts.join(", ")}.`;
  if (niche === "hvac") return `HVAC: ${sentence}`;
  if (niche === "dental") return `Dental: ${sentence}`;
  return sentence;
}

export function nicheFromLeadId(idKey: string): "HVAC" | "Dental" | null {
  const id = idKey.trim().toLowerCase();
  if (id.startsWith("hvac-")) return "HVAC";
  if (id.startsWith("dent-")) return "Dental";
  return null;
}

function matchesNiche(item: SocialItem, niche: SocialNiche): boolean {
  if (niche === "hvac") return item.leadNiche === "HVAC";
  if (niche === "dental") return item.leadNiche === "Dental";
  return true;
}

function channelOf(raw: string): { channel: QueueChannel; label: string } {
  const value = raw.trim().toLowerCase();
  if (value.includes("linkedin")) return { channel: "linkedin", label: "LinkedIn" };
  if (value.includes("facebook")) return { channel: "facebook", label: "Facebook" };
  if (!value) return { channel: "other", label: "Channel not set" };
  return { channel: "other", label: raw.trim() };
}

function leadLookup(hvac: string[][], dental: string[][]): Map<string, { niche: "HVAC" | "Dental"; business: string }> {
  const map = new Map<string, { niche: "HVAC" | "Dental"; business: string }>();
  const read = (values: string[][], niche: "HVAC" | "Dental") => {
    const headers = values[0] ?? [];
    const idIdx = findHeader(headers, ["Lead ID"]);
    const nameIdx = findHeader(headers, ["Business name"]);
    for (const row of values.slice(1)) {
      if (isBlank(row)) continue;
      const id = cell(row, idIdx).toLowerCase();
      if (!id) continue;
      map.set(id, { niche, business: cell(row, nameIdx) });
    }
  };
  read(hvac, "HVAC");
  read(dental, "Dental");
  return map;
}

export function extractSocialRecords(
  social: string[][],
  hvac: string[][] = [],
  dental: string[][] = [],
): { idKey: string; item: SocialItem }[] {
  const headers = social[0] ?? [];
  const idIdx = findHeader(headers, ["Lead ID"]);
  const businessIdx = findHeader(headers, ["Business name"]);
  const ownerIdx = findHeader(headers, ["Owner name"]);
  const channelIdx = findHeader(headers, ["Channel"]);
  const profileIdx = findHeader(headers, ["Profile URL"]);
  const noteIdx = findHeader(headers, ["Connection note"]);
  const firstIdx = findHeader(headers, ["Message 1"]);
  const secondIdx = findHeader(headers, ["Message 2"]);
  const statusIdx = findHeader(headers, ["Status"]);
  const sentIdx = findHeader(headers, ["Date sent"]);
  const leads = leadLookup(hvac, dental);
  const items: { idKey: string; item: SocialItem }[] = [];
  for (const row of social.slice(1)) {
    if (isBlank(row)) continue;
    const status = cell(row, statusIdx);
    const sentAt = parseSheetDate(cell(row, sentIdx), OWNER_TIME_ZONE)?.toISOString() ?? null;
    const stage = classifyStage(status, sentAt);
    const channel = channelOf(cell(row, channelIdx));
    const idKey = cell(row, idIdx).toLowerCase();
    const match = leads.get(idKey);
    const business = cell(row, businessIdx);
    items.push({
      idKey,
      item: {
        business,
        owner: cell(row, ownerIdx),
        channel: channel.channel,
        channelLabel: channel.label,
        profileUrl: asHttpUrl(cell(row, profileIdx)),
        connectionNote: cell(row, noteIdx),
        message1: cell(row, firstIdx),
        message2: cell(row, secondIdx),
        stage: stage.stage,
        stageLabel: stage.label,
        sentAt,
        nextStep: nextStepFor(stage.stage, channel.channel, status),
        leadNiche: match?.niche ?? nicheFromLeadId(idKey),
        leadName: match?.business || business,
      },
    });
  }
  return items;
}

export function extractSocialQueue(social: string[][], hvac: string[][] = [], dental: string[][] = []): SocialItem[] {
  return extractSocialRecords(social, hvac, dental).map((record) => record.item);
}

export function attachOutreach(
  leads: { idKey: string; lead: LeadDetail }[],
  rows: { idKey: string; item: SocialItem }[],
): Array<LeadDetail & { outreach: SocialItem[] }> {
  const groups = new Map<string, SocialItem[]>();
  for (const row of rows) {
    if (!row.idKey) continue;
    const list = groups.get(row.idKey) ?? [];
    list.push(row.item);
    groups.set(row.idKey, list);
  }
  return leads.map((record) => ({
    ...record.lead,
    outreach: record.idKey ? (groups.get(record.idKey) ?? []) : [],
  }));
}

export function parseSocialQuery(input: { stage?: string; channel?: string; niche?: string; q?: string }): SocialQuery {
  const stage: SocialQuery["stage"] =
    input.stage === "ready" ||
    input.stage === "sent" ||
    input.stage === "replied" ||
    input.stage === "not-interested" ||
    input.stage === "done" ||
    input.stage === "other"
      ? input.stage
      : "all";
  const channel: SocialQuery["channel"] =
    input.channel === "facebook" || input.channel === "linkedin" ? input.channel : "all";
  const niche: SocialQuery["niche"] = input.niche === "hvac" || input.niche === "dental" ? input.niche : "all";
  return { stage, channel, niche, q: (input.q ?? "").trim().slice(0, 80) };
}

export function socialHref(query: SocialQuery, patch: Partial<SocialQuery> = {}): string {
  const next = { ...query, ...patch };
  const params = new URLSearchParams();
  if (next.niche !== "all") params.set("niche", next.niche);
  if (next.stage !== "all") params.set("stage", next.stage);
  if (next.channel !== "all") params.set("channel", next.channel);
  if (next.q) params.set("q", next.q);
  const search = params.toString();
  return search ? `/social?${search}` : "/social";
}

export function prepareSocialQueue(items: SocialItem[], query: SocialQuery, now = new Date()): PreparedQueue {
  const nichePool = items.filter((item) => matchesNiche(item, query.niche));
  const channelPool = nichePool.filter((item) => query.channel === "all" || item.channel === query.channel);
  const stagePool = nichePool.filter((item) => query.stage === "all" || item.stage === query.stage);
  const shown = channelPool
    .filter((item) => query.stage === "all" || item.stage === query.stage)
    .filter((item) => !query.q || item.business.toLowerCase().includes(query.q.toLowerCase()));
  const stageCounts = STAGE_ORDER.map((entry) => ({
    ...entry,
    count: channelPool.filter((item) => item.stage === entry.stage).length,
  }));
  const otherCount = channelPool.filter((item) => item.stage === "other").length;
  if (otherCount > 0) stageCounts.push({ stage: "other", label: "Other", count: otherCount });
  return {
    query,
    total: items.length,
    nicheTotal: nichePool.length,
    shown,
    summary: queueSummary(nichePool, query.niche),
    nicheCounts: [
      { niche: "all", label: "All messages", count: items.length },
      {
        niche: "hvac",
        label: "HVAC",
        detail: "Heating and cooling",
        count: items.filter((item) => item.leadNiche === "HVAC").length,
      },
      {
        niche: "dental",
        label: "Dental",
        detail: "Dental offices",
        count: items.filter((item) => item.leadNiche === "Dental").length,
      },
    ],
    stageCounts,
    channelCounts: [
      { channel: "all", label: "All", count: stagePool.length },
      { channel: "facebook", label: "Facebook", count: stagePool.filter((item) => item.channel === "facebook").length },
      { channel: "linkedin", label: "LinkedIn", count: stagePool.filter((item) => item.channel === "linkedin").length },
    ],
    asOf: now.toISOString(),
  };
}
