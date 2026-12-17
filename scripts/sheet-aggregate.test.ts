import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createAdapter } from "@/lib/data";
import { aggregateGrids, toSafeWorkbook, type SheetGrids } from "@/lib/data/sheet-aggregate";
import {
  CLIENT_HEADERS,
  CONTENT_HEADERS,
  CONTENT_READ,
  EMAIL_HEADERS,
  EMAIL_READ,
  LEAD_HEADERS,
  LEAD_READ,
  SOCIAL_HEADERS,
  SOCIAL_READ,
  findHeader,
  normHeader,
  sheetRanges,
} from "@/lib/data/sheet-config";

const NOW = new Date("2026-12-17T18:00:00.000Z");

const SECRETS = [
  "Fixture HVAC Co",
  "Fixture Owner",
  "fixture@example.com",
  "555-0100",
  "fixture.example",
  "secret-teardown",
  "Fixture City",
  "secret reason",
  "secret opener",
  "Secret Rep",
  "linkedin.example",
  "facebook.example",
  "instagram.example",
  "secret platform",
  "secret offer",
  "evidence.example",
  "Fixture Email Co",
  "queue@example.com",
  "Secret subject",
  "secret body",
  "secret note",
  "Fixture Social Co",
  "Secret Owner",
  "secret dm",
  "secret post body",
  "secret caption",
  "SecretTag",
  "secret canva",
  "Fixture Client",
  "secret-domain.example",
  "client@example.com",
  "555-0199",
  "leak@example.com",
];

function lead(values: Record<string, string>): string[] {
  return LEAD_HEADERS.map((header) => values[header] ?? "");
}

function row(headers: readonly string[], values: Record<string, string>): string[] {
  return headers.map((header) => values[header] ?? "");
}

function fixture(): SheetGrids {
  return {
    hvacLeads: [
      [...LEAD_HEADERS],
      lead({
        "Lead ID": "L-1",
        "Business name": "Fixture HVAC Co",
        "Owner name": "Fixture Owner",
        Email: "fixture@example.com",
        Phone: "555-0100",
        Website: "https://fixture.example/secret",
        City: "Fixture City",
        State: "TX",
        Reviews: "40",
        Rating: "1.2",
        "Maps rank": "3",
        "Runs ads": "Yes",
        "Site issues": "secret issue",
        Score: "8",
        "Score reason": "secret reason",
        "Teardown link": "https://docs.example/tear/secret-teardown",
        "First line": "secret opener",
        Status: "Teardown ready",
        "Last touch": "called them",
        "Date added": "12/16/2026",
        "Next step": "secret next",
        Rep: "Secret Rep",
        "LinkedIn URL": "https://linkedin.example/in/secret",
        "Facebook page": "https://facebook.example/secret",
        "Instagram account": "https://instagram.example/secret",
        "Best social channel": "Instagram",
        Platform: "secret platform",
        Locations: "4",
        Fit: "Rebuild",
        Offer: "secret offer",
        "Platform evidence (fetched 15 Dec 2026)": "https://evidence.example/secret",
        "Visibility score": "4",
        "Email verified": "Yes",
      }),
      lead({
        State: "ZZ",
        "Runs ads": "YES",
        Score: "6",
        Status: "Teardown ready",
        "Last touch": "left a note",
        Fit: "tool",
        "Best social channel": "LinkedIn",
        "Visibility score": "4",
        "Email verified": "Yes",
        "Business name": "Fixture HVAC Co",
        Email: "fixture@example.com",
      }),
      lead({
        Status: "leak@example.com",
        "Business name": "Fixture HVAC Co",
        Email: "fixture@example.com",
        Phone: "555-0100",
      }),
    ],
    dentalLeads: [
      [...LEAD_HEADERS],
      lead({
        State: "California",
        Score: "3",
        Status: "Parked - top 3",
        Fit: "mystery",
        "Runs ads": "No",
        "Best social channel": "Facebook",
        "Business name": "Fixture HVAC Co",
        "Owner name": "Fixture Owner",
        Email: "fixture@example.com",
      }),
    ],
    email: [
      [...EMAIL_HEADERS],
      row(EMAIL_HEADERS, {
        "Lead ID": "E-1",
        Business: "Fixture Email Co",
        Email: "queue@example.com",
        "Email verified": "Yes",
        Fit: "Retainer",
        "Subject 1": "Secret subject",
        "Email 1": "secret body",
        "Approved (Yes/No)": "Yes",
        Notes: "secret note",
      }),
      row(EMAIL_HEADERS, {
        Business: "Fixture Email Co",
        Email: "queue@example.com",
        "Email verified": "No",
        Fit: "Manual",
        "Subject 1": "Secret subject",
        "Approved (Yes/No)": "No",
      }),
    ],
    social: [
      [...SOCIAL_HEADERS],
      row(SOCIAL_HEADERS, {
        "Business name": "Fixture Social Co",
        "Owner name": "Secret Owner",
        Channel: "LinkedIn",
        "Profile URL": "https://linkedin.example/in/secret",
        "Connection note": "secret dm",
        "Message 1": "secret dm",
        Status: "Sent",
        "Date sent": "12/16/2026",
      }),
      row(SOCIAL_HEADERS, {
        "Business name": "Fixture Social Co",
        Channel: "Instagram",
        "Profile URL": "https://instagram.example/secret",
        "Message 1": "secret dm",
        Status: "Draft",
      }),
      row(SOCIAL_HEADERS, {
        Channel: "Facebook",
        Status: "not sent",
        "Business name": "Fixture Social Co",
      }),
      row(SOCIAL_HEADERS, {
        Channel: "LinkedIn",
        Status: "queued",
        "Date sent": "soon",
        "Message 2": "secret dm",
      }),
    ],
    content: [
      [...CONTENT_HEADERS],
      row(CONTENT_HEADERS, {
        Date: "12/17/2026",
        Platform: "LinkedIn",
        Account: "Fixture Brand",
        "Post type": "Text",
        "Post text or slides": "secret post body",
        Caption: "secret caption",
        Hashtags: "#SecretTag",
        "Image file or Canva spec": "secret canva",
        "Approved (Yes/No)": "Yes",
        Notes: "secret note",
      }),
      row(CONTENT_HEADERS, {
        Date: "12/01/2026",
        Platform: "Instagram",
        Account: "Other Brand",
        "Post type": "Reel",
        "Post text or slides": "secret post body",
        "Approved (Yes/No)": "No",
      }),
    ],
    clients: [[...CLIENT_HEADERS]],
    websiteTrack: [],
    pipeline: [["Stage"]],
  };
}

function assertNoSecrets(value: unknown) {
  const text = JSON.stringify(value);
  for (const secret of SECRETS) {
    assert.equal(text.includes(secret), false, secret);
  }
  assert.equal(text.includes("example.com"), false);
}

describe("sheet header map", () => {
  it("keeps every verified header either read or ignored, with no collisions", () => {
    const groups = [
      [LEAD_HEADERS, LEAD_READ],
      [EMAIL_HEADERS, EMAIL_READ],
      [SOCIAL_HEADERS, SOCIAL_READ],
      [CONTENT_HEADERS, CONTENT_READ],
    ] as const;
    for (const [headers, read] of groups) {
      assert.equal(new Set(headers.map(normHeader)).size, headers.length);
      const readNorms = new Set(read.map(normHeader));
      assert.equal(readNorms.size, read.length);
      for (const header of read) {
        assert.ok(headers.some((item) => normHeader(item) === normHeader(header)), header);
      }
    }
    assert.equal(findHeader(["Rating", "Score reason", "Visibility score", "Score"], ["Score"]), 3);
    assert.equal(findHeader(["Email", "Email verified"], ["Email verified"]), 1);
    assert.equal(findHeader(["Platform evidence (fetched 15 Dec 2026)", "Last touch"], ["Last touch"]), 1);
    assert.equal(findHeader(["Date sent", "Date"], ["Date"]), 1);
    assert.equal(findHeader(["Approved (Yes/No)"], ["Approved (Yes/No)"]), 0);
  });

  it("requests the eight workbook tabs in one batch", () => {
    assert.deepEqual(sheetRanges(), [
      "'HVAC_Leads'!A1:ZZ",
      "'Dental_Leads'!A1:ZZ",
      "'Email_Queue'!A1:ZZ",
      "'Social_Queue'!A1:ZZ",
      "'Content_Queue'!A1:ZZ",
      "'Clients'!A1:ZZ",
      "'Website_Track'!A1:ZZ",
      "'Pipeline'!A1:ZZ",
    ]);
  });
});

describe("sheet aggregates", () => {
  it("counts the fixture and drops every lead detail", () => {
    const grids = fixture();
    const safe = toSafeWorkbook(grids);
    const snapshot = aggregateGrids(grids, "7d", NOW);
    assertNoSecrets(safe);
    assertNoSecrets(snapshot);

    assert.equal(snapshot.leads.total, 4);
    assert.deepEqual(
      snapshot.leads.byNiche.map((item) => item.value),
      [3, 1],
    );
    assert.equal(snapshot.leads.teardownsReady, 2);
    assert.equal(snapshot.leads.emailVerified.yes, 2);
    assert.equal(snapshot.leads.runsAds.yes, 2);
    assert.equal(snapshot.leads.runsAds.no, 1);
    assert.equal(snapshot.leads.averageScoreByNiche[0]?.average, 7);
    assert.equal(snapshot.leads.averageScoreByNiche[1]?.average, 3);
    assert.equal(snapshot.leads.visibility.average, 4);
    assert.equal(snapshot.leads.scoreBands.find((band) => band.label === "7-8")?.value, 1);
    assert.equal(snapshot.leads.scoreBands.find((band) => band.label === "5-6")?.value, 1);
    assert.equal(snapshot.leads.scoreBands.find((band) => band.label === "<=4")?.value, 1);
    assert.equal(snapshot.leads.unscored, 1);
    assert.ok(snapshot.leads.byState.some((item) => item.label === "TX" && item.value === 1));
    assert.ok(snapshot.leads.byState.some((item) => item.label === "CA" && item.value === 1));
    assert.ok(snapshot.leads.byState.some((item) => item.label === "Other" && item.value === 1));
    assert.equal(snapshot.leads.byStatus.some((item) => item.label === "leak@example.com"), false);
    assert.equal(snapshot.leads.activity.dated, true);
    assert.equal(snapshot.leads.activity.inRange, 1);
    assert.equal(snapshot.leads.activity.blank, 3);
    assert.ok(snapshot.leads.activity.trend && snapshot.leads.activity.trend.some((point) => point.value > 0));

    assert.equal(snapshot.email.drafted, 2);
    assert.equal(snapshot.email.approved, 1);
    assert.equal(snapshot.email.sent.tracked, false);
    assert.equal(snapshot.email.date.dated, false);
    assert.equal(snapshot.email.date.note, "no date column in sheet yet");

    assert.equal(snapshot.social.rows, 4);
    assert.equal(snapshot.social.sent, 2);
    assert.equal(snapshot.social.drafted, 2);
    assert.equal(snapshot.social.linkedin.sent, 2);
    assert.equal(snapshot.social.instagram.rows, 1);
    assert.equal(snapshot.social.instagram.drafted, 1);
    assert.equal(snapshot.social.replies.tracked, false);
    assert.equal(snapshot.social.meetings.tracked, false);
    assert.equal(snapshot.social.date.dated, true);
    assert.equal(snapshot.social.date.inRange, 1);
    assert.ok(snapshot.social.byChannel.some((item) => item.label === "LinkedIn" && item.value === 2));
    assert.ok(snapshot.social.byChannel.some((item) => item.label === "Facebook" && item.value === 1));

    assert.equal(snapshot.posts.total, 2);
    assert.equal(snapshot.posts.inRange, 1);
    assert.equal(snapshot.posts.approved, 1);
    assert.ok(snapshot.posts.byPlatform.some((item) => item.label === "LinkedIn"));
    assert.ok(snapshot.posts.byAccount.some((item) => item.label === "Fixture Brand"));
    assert.equal(snapshot.posts.date.dated, true);

    assert.equal(snapshot.clients.empty, true);
    assert.equal(snapshot.websiteTrack.empty, true);
    assert.equal(snapshot.pipelineSheet.empty, true);
    assert.equal(snapshot.totals.outreachDrafted, 4);
    assert.equal(snapshot.totals.outreachSent.value, 2);
    assert.equal(snapshot.totals.replies.tracked, false);
  });

  it("ignores Last touch when Date added is empty", () => {
    const grids = fixture();
    grids.hvacLeads = [[...LEAD_HEADERS], lead({ Score: "9", "Runs ads": "No", "Last touch": "called them", "Platform evidence (fetched 15 Dec 2026)": "https://evidence.example/secret" })];
    grids.dentalLeads = [[...LEAD_HEADERS]];
    const snapshot = aggregateGrids(grids, "7d", NOW);
    assert.equal(snapshot.leads.total, 1);
    assert.equal(snapshot.leads.activity.dated, false);
    assert.equal(snapshot.leads.activity.note, "no date column in sheet yet");
    assert.equal(snapshot.leads.activity.trend, null);
    assert.equal(snapshot.leads.averageScoreByNiche[0]?.average, 9);
    assertNoSecrets(snapshot);
    assertNoSecrets(toSafeWorkbook(grids));
  });

  it("counts a client row without copying it", () => {
    const grids = fixture();
    grids.clients = [
      [...CLIENT_HEADERS],
      ["Fixture Client", "secret-domain.example", "client@example.com", "555-0199", "secret note"],
    ];
    const snapshot = aggregateGrids(grids, "30d", NOW);
    assert.equal(snapshot.clients.empty, false);
    assert.equal(snapshot.clients.rows, 1);
    assertNoSecrets(snapshot);
    assertNoSecrets(toSafeWorkbook(grids));
  });
});

describe("sheets adapter guard", () => {
  it("requires a spreadsheet id and one credential style", () => {
    assert.throws(() => createAdapter({ METRICS_SOURCE: "sheets", GOOGLE_SHEETS_ID: "abc123" }));
    assert.throws(() => createAdapter({ METRICS_SOURCE: "sheets" }));
    const adapter = createAdapter({
      METRICS_SOURCE: "sheets",
      GOOGLE_SHEETS_ID: "abc123sheet",
      GOOGLE_SERVICE_ACCOUNT_JSON: JSON.stringify({
        client_email: "fixture@example.iam.gserviceaccount.com",
        private_key: "-----BEGIN PRIVATE KEY-----\nFAKE\n-----END PRIVATE KEY-----\n",
      }),
    });
    assert.equal(adapter.source.kind, "sheets");
    assert.equal(adapter.source.detail.includes("abc123sheet"), false);
  });
});
