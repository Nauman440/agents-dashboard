import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CONTENT_HEADERS } from "@/lib/data/sheet-config";
import {
  activitySentence,
  contentHref,
  engagementLine,
  extractContentPosts,
  imageFromCell,
  monthGrid,
  monthTitle,
  parseContentQuery,
  postedUrlFromNotes,
  prepareContent,
  readablePost,
  shiftMonth,
} from "@/lib/data/content-queue";

function cells(headers: readonly string[], values: Record<string, string>): string[] {
  return headers.map((header) => values[header] ?? "");
}

const NOW = new Date("2026-12-22T04:00:00.000Z");

describe("content queue", () => {
  const rows = [
    [...CONTENT_HEADERS],
    cells(CONTENT_HEADERS, {
      Date: "2026-12-16",
      Platform: "LinkedIn",
      Account: "Fixture Personal",
      "Post type": "Offer post",
      "Post text or slides": "Fixture LinkedIn text",
      Caption: "",
      Hashtags: "#Fixture",
      "Image file or Canva spec": "Wed-LinkedIn-1.png — https://drive.google.com/file/d/fixture-linkedin/view",
      "Approved (Yes/No)": "Yes",
      Notes: "Posted on Fixture Personal LinkedIn on 2026-12-16: https://www.linkedin.com/feed/update/urn:li:activity:111/",
    }),
    cells(CONTENT_HEADERS, {
      Date: "2026-12-16",
      Platform: "Instagram",
      Account: "Fixture Brand",
      "Post type": "Offer post",
      "Post text or slides": "Image headline: Fixture",
      Caption: "Fixture Instagram caption",
      Hashtags: "#fixture",
      "Image file or Canva spec": "Wed-Instagram-1.png — https://drive.google.com/file/d/fixture-instagram/view",
      "Approved (Yes/No)": "Yes",
      Notes: "Posted on Fixture Brand Instagram on 2026-12-16: https://www.instagram.com/p/FixtureOne/",
    }),
    cells(CONTENT_HEADERS, {
      Date: "2026-12-17",
      Platform: "LinkedIn",
      Account: "Fixture Personal",
      "Post type": "Experience / problem-solving (dental)",
      "Post text or slides": "Fixture Thursday text",
      Hashtags: "#FixtureDental",
      "Image file or Canva spec": "Thu-LinkedIn-1.png — https://drive.google.com/file/d/fixture-thursday/view",
      "Approved (Yes/No)": "Yes",
      Notes:
        "From teardown FIX-001. Posted on Fixture Personal LinkedIn on 2026-12-17: https://www.linkedin.com/feed/update/urn:li:activity:222/",
    }),
    cells(CONTENT_HEADERS, {
      Date: "2026-12-18",
      Platform: "Instagram",
      Account: "Fixture Brand",
      "Post type": "Offer post",
      "Post text or slides": "Waiting fixture",
      "Approved (Yes/No)": "No",
      Notes: "Needs a look.",
    }),
    cells(CONTENT_HEADERS, {
      Date: "2026-12-18",
      Platform: "LinkedIn",
      Account: "Fixture Personal",
      "Post type": "Offer post",
      "Post text or slides": "Draft fixture",
      Notes: "",
    }),
  ];

  it("reads posted links, drive images, and approval without scraping", () => {
    assert.equal(
      postedUrlFromNotes("From teardown FIX-001. Posted on 2026-12-17: https://www.linkedin.com/feed/update/urn:li:activity:222/"),
      "https://www.linkedin.com/feed/update/urn:li:activity:222/",
    );
    assert.equal(postedUrlFromNotes("See https://drive.google.com/file/d/fixture/view"), null);
    assert.deepEqual(imageFromCell("Wed-LinkedIn-1.png — https://drive.google.com/file/d/fixture-linkedin/view"), {
      name: "Wed-LinkedIn-1.png",
      url: "https://drive.google.com/file/d/fixture-linkedin/view",
    });
    const extracted = extractContentPosts(rows);
    assert.equal(extracted.engagementTracked, false);
    assert.equal(extracted.posts[0]?.status, "posted");
    assert.equal(extracted.posts[0]?.postUrl, "https://www.linkedin.com/feed/update/urn:li:activity:111/");
    assert.equal(extracted.posts[0]?.imageUrl, "https://drive.google.com/file/d/fixture-linkedin/view");
    assert.equal(extracted.posts[2]?.postType, "Experience and problem-solving (dental)");
    assert.equal(extracted.posts[3]?.status, "waiting");
    assert.equal(extracted.posts[3]?.statusLabel, "Waiting for approval");
    assert.equal(extracted.posts[4]?.status, "draft");
    assert.equal(engagementLine(extracted.posts[0]!, false), "Engagement not tracked yet");
    assert.equal(activitySentence(extracted.posts[1]!), "Posted an Instagram post on Fixture Brand.");
    assert.equal(activitySentence(extracted.posts[3]!), "Created an Instagram post for Fixture Brand, waiting for approval.");
  });

  it("defaults daily view to today and builds a Monday week", () => {
    const extracted = extractContentPosts(rows);
    const daily = prepareContent(extracted, parseContentQuery({}), NOW);
    assert.equal(daily.day, "2026-12-22");
    assert.equal(daily.heading, "Tuesday, 22 December");
    assert.equal(daily.shown.length, 0);
    assert.equal(daily.emptyMessage, "Nothing scheduled for today");
    assert.match(daily.summary, /Nothing scheduled for today/);
    const friday = prepareContent(extracted, parseContentQuery({ day: "2026-12-18" }), NOW);
    assert.equal(friday.heading, "Friday, 18 December");
    assert.equal(friday.shown.length, 2);
    assert.equal(friday.counts.waiting, 1);
    const thursday = prepareContent(extracted, parseContentQuery({ day: "2026-12-17" }), NOW);
    assert.equal(thursday.heading, "Thursday, 17 December");
    assert.equal(
      thursday.summary,
      "On Thursday 17 December, the Content Creator made 1 post: 1 on LinkedIn. Engagement is not tracked yet.",
    );
    const weekly = prepareContent(extracted, parseContentQuery({ view: "weekly", week: "2026-12-16" }), NOW);
    assert.equal(weekly.week, "2026-12-14");
    assert.equal(weekly.shown.length, 5);
    assert.equal(weekly.days.find((day) => day.label === "Wed")?.total, 2);
    assert.equal(weekly.days.find((day) => day.label === "Thu")?.linkedin, 1);
    assert.equal(contentHref(weekly.query), "/content?view=weekly&week=2026-12-14");
    assert.equal(contentHref(thursday.query), "/content?day=2026-12-17");
    const empty = prepareContent(extracted, parseContentQuery({ day: "2026-12-21" }), NOW);
    assert.equal(empty.emptyMessage, "Nothing scheduled for this day");
    assert.equal(empty.shown.length, 0);
    assert.equal(daily.postCounts["2026-12-16"], 2);
    assert.equal(daily.calendarMonth, "2026-12");
    assert.equal(monthTitle("2026-12"), "December 2026");
    assert.equal(shiftMonth("2026-12", -1), "2026-11");
    assert.equal(monthGrid("2026-12")[0], null);
    assert.equal(monthGrid("2026-12")[1], "2026-12-01");
  });

  it("reads engagement columns when the sheet gains them", () => {
    const headers = [...CONTENT_HEADERS, "Likes", "Comments"];
    const extracted = extractContentPosts([
      headers,
      cells(headers, {
        Date: "2026-12-17",
        Platform: "LinkedIn",
        Account: "Fixture Personal",
        "Approved (Yes/No)": "Yes",
        Notes: "https://www.linkedin.com/feed/update/urn:li:activity:333/",
        Likes: "12",
        Comments: "3",
      }),
    ]);
    assert.equal(extracted.engagementTracked, true);
    assert.equal(extracted.posts[0]?.engagement.likes, 12);
    assert.equal(engagementLine(extracted.posts[0]!, true), "12 likes, 3 comments");
  });

  it("shows LinkedIn text and Instagram caption with the image headline", () => {
    const extracted = extractContentPosts(rows);
    assert.deepEqual(readablePost(extracted.posts[0]!), {
      headlineLabel: null,
      headline: null,
      text: "Fixture LinkedIn text",
      hashtags: "#Fixture",
    });
    assert.deepEqual(readablePost(extracted.posts[1]!), {
      headlineLabel: "Image headline",
      headline: "Fixture",
      text: "Fixture Instagram caption",
      hashtags: "#fixture",
    });
  });
});
