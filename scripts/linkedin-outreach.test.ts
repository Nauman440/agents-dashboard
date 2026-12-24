import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  centralDay,
  extractLinkedInComments,
  extractLinkedInLog,
  extractLinkedInPeople,
  linkedInHref,
  linkedInSpreadsheetId,
  parseLinkedInQuery,
  prepareLinkedIn,
} from "@/lib/data/linkedin-outreach";

const NOW = new Date("2026-12-24T11:58:00.000Z");

describe("linkedin outreach", () => {
  it("uses the US Central date and falls back to the row date", () => {
    assert.deepEqual(centralDay("2026-12-16 1:44 PM CT / 2026-12-17 12:44 AM PKT", "2026-12-15"), {
      day: "2026-12-16",
      label: "1:44 PM CT",
    });
    assert.equal(centralDay("not a time (no note: limit)", "2026-12-22").day, "2026-12-22");
    assert.equal(linkedInSpreadsheetId({}), "1-Y8LBBl9-j2nmtJ01CBLfvG18uyIjjl1mulOVpU84h0");
  });

  it("builds a day summary from the actual rows", () => {
    const people = extractLinkedInPeople([
      ["Date added", "Industry", "Name", "Business", "Town", "State", "LinkedIn URL", "Status", "Sent at", "Accepted at"],
      ["2026-12-22", "HVAC", "Fixture Owner", "Fixture Air", "Tampa", "FL", "https://www.linkedin.com/in/fixture-owner", "Sent", "2026-12-22 9:15 AM CT / 8:15 PM PKT", ""],
      ["2026-12-22", "Dental", "Fixture Dentist", "Fixture Dental", "Austin", "TX", "https://www.linkedin.com/in/fixture-dentist", "Sent", "2026-12-22 5:18 PM CT / 2026-12-23 4:18 AM PKT (no note: limit)", ""],
      ["2026-12-22", "HVAC", "Fixture Hold", "Fixture Hold Co", "Miami", "FL", "", "Hold - confirm owner", "", ""],
      ["2026-12-21", "Dental", "Fixture Connected", "Fixture Smile", "Dallas", "TX", "", "Already connected", "", ""],
      ["2026-12-20", "HVAC", "Fixture Accepted", "Fixture Heat", "Orlando", "FL", "", "Accepted", "2026-12-20 10:00 AM CT", "2026-12-21 9:00 AM CT"],
    ]);
    const comments = extractLinkedInComments([
      ["Date", "Industry", "Post author", "Author title/business", "Town/State", "Post URL", "Post summary", "Draft comment", "Status", "Posted at"],
      ["2026-12-22", "HVAC", "Fixture Author", "Fixture Air", "Tampa, FL", "https://www.linkedin.com/posts/fixture", "A tip", "Useful tip.", "Commented", "2026-12-22 2:53 PM CT / 2026-12-23 1:53 AM PKT (post liked)"],
    ]);
    const log = extractLinkedInLog([
      ["Date", "HVAC requests sent", "Dental requests sent", "Comments posted", "Acceptances", "Replies", "Followers", "Connections"],
      ["2026-12-22", "9", "9", "9", "0", "0", "795", "756"],
      ["2026-12-23", "0", "0", "0", "0", "0", "795", "756"],
    ]);
    const today = prepareLinkedIn({ people, comments, log }, parseLinkedInQuery({}), NOW);
    assert.equal(today.summary, "Nothing logged for today yet");
    const day = prepareLinkedIn({ people, comments, log }, parseLinkedInQuery({ day: "2026-12-22" }), NOW);
    assert.equal(
      day.summary,
      "On Tuesday 22 December, the LinkedIn bot sent 2 connection requests (1 to HVAC owner, 1 to dentist) and posted 1 comment. No one accepted a request or replied.",
    );
    assert.equal(day.followersLine, "795 followers and 756 connections");
    assert.equal(day.totals.sentWaiting, 2);
    assert.equal(day.totals.hold, 1);
    assert.equal(day.totals.accepted, 1);
    assert.equal(day.totals.connected, 1);
    assert.equal(linkedInHref(day.query), "/linkedin?day=2026-12-22");
    const quiet = prepareLinkedIn({ people, comments, log }, parseLinkedInQuery({ day: "2026-12-23" }), NOW);
    assert.equal(
      quiet.summary,
      "On Wednesday 23 December, the LinkedIn bot sent no connection requests and posted no comments. No one accepted a request or replied.",
    );
    assert.equal(quiet.followersLine, "795 followers and 756 connections");
    const pending = prepareLinkedIn({ people, comments, log }, parseLinkedInQuery({ status: "pending", industry: "hvac" }), NOW);
    assert.deepEqual(pending.people.map((person) => person.name), ["Fixture Owner"]);
    assert.equal(pending.statusCounts.find((item) => item.status === "pending")?.count, 2);
    assert.equal(pending.statusCounts.find((item) => item.status === "accepted")?.count, 1);
    assert.equal(pending.statusCounts.find((item) => item.status === "sent")?.count, 3);
    assert.equal(pending.statusCounts.find((item) => item.status === "hold")?.count, 1);
    assert.equal(pending.statusCounts.find((item) => item.status === "connected")?.count, 1);
    const sent = prepareLinkedIn({ people, comments, log }, parseLinkedInQuery({ status: "sent" }), NOW);
    assert.deepEqual(sent.people.map((person) => person.name), ["Fixture Owner", "Fixture Dentist", "Fixture Accepted"]);
    assert.equal(linkedInHref(sent.query), "/linkedin?day=2026-12-24&status=sent");
    assert.equal(parseLinkedInQuery({ status: "total-sent" }).status, "sent");
    assert.equal(linkedInHref(pending.query), "/linkedin?day=2026-12-24&industry=hvac&status=pending");
    const accepted = prepareLinkedIn({ people, comments, log }, parseLinkedInQuery({ status: "accepted" }), NOW);
    assert.deepEqual(accepted.people.map((person) => person.name), ["Fixture Accepted"]);
    const noneAccepted = prepareLinkedIn(
      { people: people.filter((person) => person.name !== "Fixture Accepted"), comments, log },
      parseLinkedInQuery({ status: "accepted" }),
      NOW,
    );
    assert.equal(noneAccepted.people.length, 0);
    assert.equal(noneAccepted.emptyPeopleMessage, "No one has accepted a connection request yet");
    const held = prepareLinkedIn({ people, comments, log }, parseLinkedInQuery({ status: "hold" }), NOW);
    assert.deepEqual(held.people.map((person) => person.name), ["Fixture Hold"]);
    const connected = prepareLinkedIn({ people, comments, log }, parseLinkedInQuery({ status: "connected" }), NOW);
    assert.deepEqual(connected.people.map((person) => person.name), ["Fixture Connected"]);
    const searched = prepareLinkedIn({ people, comments, log }, parseLinkedInQuery({ status: "sent", industry: "hvac", q: "owner" }), NOW);
    assert.deepEqual(searched.people.map((person) => person.name), ["Fixture Owner"]);
  });
});
