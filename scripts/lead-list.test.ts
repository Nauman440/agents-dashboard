import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseSheetDate } from "@/lib/data/sheet-aggregate";
import { LEAD_HEADERS } from "@/lib/data/sheet-config";
import { OWNER_TIME_ZONE } from "@/lib/time";
import {
  addedPhrase,
  cacheControlFor,
  displayDomain,
  emailHref,
  emptyAddedMessage,
  extractLeadDetails,
  formatLocation,
  lastPostPhrase,
  leadHref,
  parseLeadQuery,
  phoneHref,
  prepareLeads,
  safeHttpUrl,
  scorePresentation,
  socialUrl,
  statusPresentation,
} from "@/lib/data/lead-list";

function lead(values: Record<string, string>): string[] {
  return LEAD_HEADERS.map((header) => values[header] ?? "");
}

const hvac = [
  [...LEAD_HEADERS],
  lead({
    "Lead ID": "LEAD-SECRET-99",
    "Business name": "Fixture Heat Co",
    "Owner name": "Owner Secret",
    Email: "heat@example.com",
    Phone: "555-0100",
    Website: "https://fixture-heat.example",
    City: "Dallas",
    State: "Texas",
    Score: "8",
    "Score reason": "secret reason",
    "Teardown link": "https://reports.example/fixture",
    Status: "Teardown ready",
    "Last touch": "12/16/2026",
    "Next step": "Send the report",
    Fit: "Rebuild",
    "Best social channel": "Instagram",
    "Email verified": "Yes",
  }),
  lead({
    "Business name": "Fixture Air",
    City: "Austin",
    State: "TX",
    Score: "4",
    Status: "Parked - top 3",
    Fit: "Manual",
    Email: "air@example.com",
    Phone: "555-0101",
    "Email verified": "No",
  }),
  lead({
    "Lead ID": "LEAD-SECRET-99",
    "Owner name": "Owner Secret",
    Status: "leak@example.com",
    Website: "javascript:alert(1)",
    "Teardown link": "javascript:alert(1)",
  }),
];

const dental = [
  [...LEAD_HEADERS],
  lead({
    "Business name": "Fixture Dental",
    City: "Dallas",
    State: "CA",
    Score: "9",
    Status: "Researched",
    Fit: "Retainer",
    Email: "dental@example.com",
    Phone: "(555) 010-0002",
    "Best social channel": "Facebook",
  }),
];

describe("lead list", () => {
  const leads = extractLeadDetails(hvac, dental);

  it("keeps contact fields and drops ids, owners, and unsafe links", () => {
    const text = JSON.stringify(leads);
    assert.equal(text.includes("LEAD-SECRET-99"), false);
    assert.equal(text.includes("Owner Secret"), false);
    assert.equal(text.includes("secret reason"), false);
    assert.equal(text.includes("javascript:"), false);
    assert.equal(leads[0]?.business, "Fixture Heat Co");
    assert.equal(leads[0]?.email, "heat@example.com");
    assert.equal(leads[0]?.phone, "555-0100");
    assert.equal(leads[0]?.website, "https://fixture-heat.example/");
    assert.equal(leads[0]?.teardownUrl, "https://reports.example/fixture");
    assert.equal(leads[0]?.state, "TX");
    assert.equal(leads[0]?.emailVerified, true);
    assert.equal(safeHttpUrl("javascript:alert(1)"), null);
    assert.equal(emailHref("heat@example.com"), "mailto:heat@example.com");
    assert.equal(phoneHref("(555) 010-0002"), "tel:5550100002");
  });

  it("maps a Website column to a visit link and a clean domain", () => {
    const headers = [...LEAD_HEADERS];
    assert.equal(headers.indexOf("Website"), 5);
    const [found] = extractLeadDetails(
      [
        headers,
        lead({
          "Business name": "A Plus Air",
          Website: "https://www.aplusac.com/",
          "LinkedIn URL": "https://linkedin.example/in/secret",
          "Facebook page": "http://facebook.example/secret",
        }),
      ],
      [headers],
    );
    assert.equal(found?.website, "https://www.aplusac.com/");
    assert.equal(displayDomain(found?.website ?? ""), "aplusac.com");
    const [plain] = extractLeadDetails(
      [headers, lead({ "Business name": "Plain Site", Website: "http://plain-site.example/path/" })],
      [headers],
    );
    assert.equal(plain?.website, "http://plain-site.example/path/");
    assert.equal(displayDomain(plain?.website ?? ""), "plain-site.example");
    const [missing] = extractLeadDetails(
      [headers, lead({ "Business name": "No Site", Website: "" })],
      [headers],
    );
    assert.equal(missing?.website, "");
  });

  it("speaks in plain words for score, status, place, and offer", () => {
    assert.deepEqual(scorePresentation(8), { text: "8/10", word: "Good", tone: "good" });
    assert.equal(scorePresentation(9).word, "Strong");
    assert.equal(scorePresentation(5).word, "Okay");
    assert.equal(scorePresentation(4).word, "Weak");
    assert.equal(scorePresentation(null).text, "No score");
    assert.equal(statusPresentation("Teardown ready").label, "Report ready");
    assert.equal(statusPresentation("Parked - top 3").label, "On hold");
    assert.equal(statusPresentation("Excluded - specialist").label, "Not a fit");
    assert.equal(formatLocation("Dallas", "TX"), "Dallas, TX");
    assert.equal(formatLocation("", "Unknown"), "Location not listed");
  });

  it("filters by niche, search, status, and state, and sorts by score", () => {
    const all = prepareLeads(leads, parseLeadQuery({}));
    assert.equal(all.totalAll, 4);
    assert.equal(all.totalHvac, 3);
    assert.equal(all.totalDental, 1);
    assert.equal(all.shown[0]?.business, "Fixture Dental");
    assert.equal(all.shown[1]?.business, "Fixture Heat Co");
    assert.equal(all.shown.at(-1)?.score, null);

    const hvacOnly = prepareLeads(leads, parseLeadQuery({ niche: "hvac", q: "austin" }));
    assert.equal(hvacOnly.nicheTotal, 3);
    assert.equal(hvacOnly.shown.length, 1);
    assert.equal(hvacOnly.shown[0]?.business, "Fixture Air");
    assert.equal(leadHref(hvacOnly.query), "/leads?niche=hvac&q=austin");

    const held = prepareLeads(leads, parseLeadQuery({ status: "on-hold" }));
    assert.equal(held.shown.length, 1);
    assert.equal(held.shown[0]?.business, "Fixture Air");

    const texas = prepareLeads(leads, parseLeadQuery({ state: "TX", sort: "name" }));
    assert.deepEqual(
      texas.shown.map((lead) => lead.business),
      ["Fixture Air", "Fixture Heat Co"],
    );
    assert.equal(leadHref(texas.query), "/leads?sort=name&state=TX");
  });

  it("filters Date added in Pakistan time and does not use Last touch", () => {
    const now = new Date("2026-12-16T19:30:00.000Z");
    assert.equal(parseSheetDate("17 Dec 2026", OWNER_TIME_ZONE)?.toISOString(), parseSheetDate("2026-12-17", OWNER_TIME_ZONE)?.toISOString());
    assert.equal(parseSheetDate("12/17/2026", OWNER_TIME_ZONE)?.toISOString(), parseSheetDate("2026-12-17", OWNER_TIME_ZONE)?.toISOString());
    const serial = (Date.UTC(2026, 11, 17) - Date.UTC(1899, 11, 30)) / 86400000;
    const fromSerial = parseSheetDate(String(serial), OWNER_TIME_ZONE);
    assert.equal(fromSerial?.toISOString(), parseSheetDate("2026-12-17 00:00", OWNER_TIME_ZONE)?.toISOString());

    const headers = [...LEAD_HEADERS];
    const rows = extractLeadDetails(
      [
        headers,
        lead({
          "Business name": "Just after midnight",
          "Date added": "2026-12-16T19:10:00.000Z",
          "Last touch": "called yesterday",
        }),
        lead({
          "Business name": "Still yesterday",
          "Date added": "2026-12-16 23:30",
          "Last touch": "2026-12-17",
        }),
        lead({ "Business name": "No date yet", "Last touch": "left a note" }),
      ],
      [headers],
    );
    const today = prepareLeads(rows, parseLeadQuery({ added: "today" }), now);
    assert.deepEqual(today.shown.map((item) => item.business), ["Just after midnight"]);
    assert.equal(today.addedCounts.all, 3);
    assert.equal(today.addedCounts.today, 1);
    assert.equal(today.addedCounts.yesterday, 1);
    assert.equal(addedPhrase(rows[2]?.addedAt ?? null, now), "Added before date tracking");
    assert.equal(addedPhrase(rows[0]?.addedAt ?? null, now), "Added today");
    assert.match(emptyAddedMessage("today", now), /No leads added today yet/);
    assert.match(emptyAddedMessage("today", now), /17 Dec/);
    const week = prepareLeads(rows, parseLeadQuery({ added: "7d" }), now);
    assert.equal(week.shown.length, 2);
    assert.equal(leadHref(today.query), "/leads?added=today");
  });

  it("maps social profiles without touching the website", () => {
    const now = new Date("2026-12-17T12:00:00.000Z");
    const headers = [...LEAD_HEADERS];
    const [found] = extractLeadDetails(
      [
        headers,
        lead({
          "Business name": "Social Co",
          Website: "https://www.aplusac.com/",
          "LinkedIn URL": "https://www.linkedin.com/in/social-co",
          "Facebook page": "socialco",
          "Instagram account": "@social.co",
          "Facebook last post": "2026-12-01",
          "Instagram last post": "none",
          "Best social channel": "Instagram",
        }),
      ],
      [headers],
    );
    assert.equal(found?.website, "https://www.aplusac.com/");
    assert.equal(found?.linkedinUrl, "https://www.linkedin.com/in/social-co");
    assert.equal(found?.facebookUrl, "https://facebook.com/socialco");
    assert.equal(found?.instagramUrl, "https://instagram.com/social.co");
    assert.equal(socialUrl("facebook", "not found"), null);
    assert.equal(socialUrl("instagram", "n/a"), null);
    assert.equal(lastPostPhrase(found?.facebookLastPost ?? null, now), "Last post: 2 weeks ago");
    assert.equal(lastPostPhrase(found?.instagramLastPost ?? null, now), null);
  });

  it("marks only the leads page as private", () => {
    const headers = cacheControlFor("/leads");
    assert.equal(headers?.["Cache-Control"], "private, no-store");
    assert.equal(headers?.["CDN-Cache-Control"], "no-store");
    assert.equal(cacheControlFor("/social")?.["Cache-Control"], "private, no-store");
    assert.equal(cacheControlFor("/content")?.["Cache-Control"], "private, no-store");
    assert.equal(cacheControlFor("/instagram")?.["Cache-Control"], "private, no-store");
    assert.equal(cacheControlFor("/linkedin")?.["Cache-Control"], "private, no-store");
    assert.equal(cacheControlFor("/"), null);
    assert.equal(cacheControlFor("/api/leads"), null);
  });
});
