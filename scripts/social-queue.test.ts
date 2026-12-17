import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LEAD_HEADERS, SOCIAL_HEADERS } from "@/lib/data/sheet-config";
import { extractLeadRecords } from "@/lib/data/lead-list";
import {
  attachOutreach,
  classifyStage,
  extractSocialQueue,
  extractSocialRecords,
  nextStepFor,
  prepareSocialQueue,
  queueSummary,
  sentPhrase,
} from "@/lib/data/social-queue";

function cells(headers: readonly string[], values: Record<string, string>): string[] {
  return headers.map((header) => values[header] ?? "");
}

const NOW = new Date("2026-12-17T12:00:00.000Z");

describe("social queue", () => {
  const hvac = [
    [...LEAD_HEADERS],
    cells(LEAD_HEADERS, { "Lead ID": "FAKE-H-1", "Business name": "Fixture Heat" }),
  ];
  const dental = [
    [...LEAD_HEADERS],
    cells(LEAD_HEADERS, { "Lead ID": "FAKE-D-1", "Business name": "Fixture Dental" }),
  ];
  const social = [
    [...SOCIAL_HEADERS],
    cells(SOCIAL_HEADERS, {
      "Lead ID": "FAKE-H-1",
      "Business name": "Fixture Heat",
      "Owner name": "Pat Fixture",
      Channel: "LinkedIn",
      "Profile URL": "https://www.linkedin.com/in/fixture-heat",
      "Connection note": "Hello from the fixture",
      "Message 1": "First fixture message",
      "Message 2": "Follow-up fixture message",
    }),
    cells(SOCIAL_HEADERS, {
      "Lead ID": "FAKE-D-1",
      "Business name": "Fixture Dental",
      Channel: "Facebook",
      "Profile URL": "https://facebook.com/fixture-dental",
      "Message 1": "Dental first message",
      "Message 2": "Dental follow-up",
      Status: "Replied",
      "Date sent": "2026-12-01",
    }),
    cells(SOCIAL_HEADERS, {
      "Business name": "Fixture Other",
      Channel: "Facebook",
      "Message 1": "Another first message",
      "Message 2": "Another follow-up",
      Status: "Not interested",
    }),
  ];

  it("maps blank status to ready and keeps messages off the lead website", () => {
    const items = extractSocialQueue(social, hvac, dental);
    assert.equal(queueSummary([items[0]!]), "1 message ready, none sent yet.");
    assert.match(queueSummary(items), /1 ready to send/);
    assert.equal(items[0]?.stage, "ready");
    assert.equal(items[0]?.stageLabel, "Ready to send");
    assert.equal(items[0]?.leadNiche, "HVAC");
    assert.equal(items[0]?.leadName, "Fixture Heat");
    assert.equal(items[0]?.profileUrl, "https://www.linkedin.com/in/fixture-heat");
    assert.equal(items[0]?.connectionNote, "Hello from the fixture");
    assert.match(items[0]?.nextStep ?? "", /connection request/);
    assert.equal(items[1]?.leadNiche, "Dental");
    assert.equal(items[1]?.stage, "replied");
    assert.equal(sentPhrase(items[1]?.sentAt ?? null, NOW), "Sent 16 days ago");
    assert.equal(items[2]?.stage, "not-interested");
    assert.equal(JSON.stringify(items).includes("FAKE-H-1"), false);
    const joined = attachOutreach(extractLeadRecords(hvac, dental), extractSocialRecords(social, hvac, dental));
    const heat = joined.find((item) => item.business === "Fixture Heat");
    const dentalLead = joined.find((item) => item.business === "Fixture Dental");
    assert.equal(heat?.outreach.length, 1);
    assert.equal(heat?.outreach[0]?.stageLabel, "Ready to send");
    assert.match(heat?.outreach[0]?.nextStep ?? "", /connection request/);
    assert.equal(dentalLead?.outreach[0]?.stage, "replied");
    assert.equal(JSON.stringify(joined).includes("FAKE-H-1"), false);
    assert.equal(JSON.stringify(joined).includes("FAKE-D-1"), false);
  });

  it("maps common statuses and filters by channel and name", () => {
    assert.deepEqual(classifyStage("", null), { stage: "ready", label: "Ready to send" });
    assert.equal(classifyStage("Sent", null).stage, "sent");
    assert.equal(classifyStage("Connected", null).stage, "sent");
    assert.equal(classifyStage("No reply", null).stage, "sent");
    assert.equal(nextStepFor("sent", "linkedin", "No reply"), "No reply yet. Send the follow-up message.");
    assert.equal(classifyStage("Booked a meeting", null).stage, "done");
    assert.equal(classifyStage("Declined", null).stage, "not-interested");
    assert.equal(classifyStage("Needs a human look", null).label, "Needs a human look");
    const items = extractSocialQueue(social, hvac, dental);
    const facebook = prepareSocialQueue(items, { stage: "all", channel: "facebook", q: "" }, NOW);
    assert.equal(facebook.shown.length, 2);
    assert.equal(facebook.channelCounts.find((item) => item.channel === "linkedin")?.count, 1);
    const search = prepareSocialQueue(items, { stage: "all", channel: "all", q: "dental" }, NOW);
    assert.deepEqual(search.shown.map((item) => item.business), ["Fixture Dental"]);
  });
});
