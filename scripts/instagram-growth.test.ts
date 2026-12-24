import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  eventSentence,
  extractInstagramAccounts,
  extractInstagramStats,
  instagramHref,
  instagramSpreadsheetId,
  parseInstagramActions,
  parseInstagramQuery,
  prepareInstagram,
} from "@/lib/data/instagram-growth";

const HEADERS = [
  "Lead ID",
  "Business name",
  "Owner name",
  "Email",
  "Phone",
  "Website",
  "City",
  "State",
  "Instagram account",
  "Instagram handle",
  "Instagram status",
  "Date added to Instagram list",
  "Instagram actions",
  "Instagram notes",
];

function row(values: Record<string, string>): string[] {
  return HEADERS.map((header) => values[header] ?? "");
}

const NOW = new Date("2026-12-24T10:00:00.000Z");

describe("instagram growth", () => {
  it("splits combined actions and keeps unparsed text", () => {
    const parsed = parseInstagramActions(
      'followed + liked + commented 2026-12-16 ~11:50-11:58 AM CT; post https://www.instagram.com/p/FixturePost/; comment: "Nice local crew."; extra note',
    );
    assert.deepEqual(
      parsed.events.map((event) => event.action),
      ["followed", "liked", "commented"],
    );
    assert.equal(parsed.events[0]?.day, "2026-12-16");
    assert.equal(parsed.events[2]?.postUrl, "https://www.instagram.com/p/FixturePost/");
    assert.equal(parsed.events[2]?.comment, "Nice local crew.");
    assert.equal(parsed.leftover, "extra note");
    assert.equal(eventSentence(parsed.events[0]!, "Fixture Air"), "Followed Fixture Air.");
    const skipped = parseInstagramActions('not followed 2026-12-16 ~4:01 PM CT: profile page unavailable');
    assert.equal(skipped.events[0]?.action, "skipped");
    const queued = parseInstagramActions("follow recommendation only; engagement drafts to be drawn in later sessions");
    assert.equal(queued.events.length, 0);
    assert.match(queued.leftover, /follow recommendation only/);
  });

  it("defaults daily view to today and filters the account list", () => {
    const accounts = extractInstagramAccounts([
      HEADERS,
      row({
        "Business name": "Fixture Air",
        City: "Tampa",
        State: "FL",
        "Instagram handle": "@fixtureair",
        "Instagram status": "commented",
        "Date added to Instagram list": "2026-12-16",
        "Instagram actions":
          'followed 2026-12-23 9:41 AM CT; liked + commented 2026-12-23 10:35 AM CT; post https://www.instagram.com/p/FixtureTwo/; comment: "Good work."',
      }),
      row({
        "Business name": "Fixture Wait",
        City: "Austin",
        State: "TX",
        "Instagram handle": "fixturewait",
        "Instagram status": "queued",
        "Date added to Instagram list": "2026-12-23",
        "Instagram actions": "follow+comment",
      }),
    ]);
    assert.equal(accounts[0]?.profileUrl, "https://instagram.com/fixtureair");
    const today = prepareInstagram({ accounts, stats: [] }, parseInstagramQuery({}), NOW);
    assert.equal(today.day, "2026-12-24");
    assert.equal(today.emptyMessage, "Nothing logged for today yet");
    assert.equal(today.summary, "Nothing logged for today yet");
    assert.equal(today.yesterday, "2026-12-23");
    assert.equal(today.totals.accounts, 2);
    assert.equal(today.totals.followedTotal, 1);
    assert.equal(today.totals.followedWaitingComment, 0);
    assert.equal(today.totals.waiting, 1);
    assert.equal(today.statusCounts.find((item) => item.status === "queued")?.label, "Waiting for the bot to follow");
    const wednesday = prepareInstagram({ accounts, stats: [] }, parseInstagramQuery({ day: "2026-12-23" }), NOW);
    assert.equal(wednesday.events.length, 3);
    assert.equal(
      wednesday.summary,
      "On Wednesday 23 December, the Instagram bot followed 1 new HVAC company, liked and commented on 1 post and added 1 new company to its list.",
    );
    assert.equal(wednesday.added.length, 1);
    const texas = prepareInstagram({ accounts, stats: [] }, parseInstagramQuery({ state: "TX", status: "queued" }), NOW);
    assert.deepEqual(
      texas.accounts.map((account) => account.business),
      ["Fixture Wait"],
    );
    assert.equal(instagramHref(wednesday.query), "/instagram?day=2026-12-23");
    assert.equal(instagramSpreadsheetId({}), "1vusIPDQYpJ2U2w38OAMWW9Vak0HoaJLjVeUwTH57aew");
    assert.equal(extractInstagramStats([]).length, 0);
  });
});
