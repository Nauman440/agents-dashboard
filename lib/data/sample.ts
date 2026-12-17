import { previewNames } from "@/lib/format";
import { allocate, hashString, mulberry32, pickOne, randInt } from "@/lib/data/numbers";
import type { AgentId, AgentRun, Brand, MetricKey, Vertical } from "@/lib/data/types";
import { addZonedDays, dayKey, startOfZonedDay, weekdayIndex, zonedDateTime, zonedParts } from "@/lib/time";

/**
 * Simulated history for every agent.
 * The dashboard labels this source "Sample data" until METRICS_SOURCE changes.
 * Each calendar day is seeded, so a refresh shows the same day and a new day extends the history.
 */

interface Business {
  name: string;
  city: string;
}

const HVAC: Business[] = [
  { name: "Summit Air Comfort", city: "Dallas" },
  { name: "Hearth & Coil Heating", city: "Denver" },
  { name: "Lakewood Comfort Systems", city: "Chicago" },
  { name: "Piedmont Air Co.", city: "Charlotte" },
  { name: "Redwood Climate", city: "Sacramento" },
  { name: "Harbor Breeze HVAC", city: "Tampa" },
  { name: "Ironwood Mechanical", city: "Minneapolis" },
  { name: "Cinder & Cool", city: "Phoenix" },
  { name: "Northline Heating", city: "Boston" },
  { name: "Mesa Duct & Air", city: "Albuquerque" },
  { name: "Copperline Air", city: "Kansas City" },
  { name: "Brightloom Comfort", city: "Nashville" },
];

const DENTAL: Business[] = [
  { name: "BrightBite Family Dental", city: "Phoenix" },
  { name: "Oak & Ivory Dental", city: "Austin" },
  { name: "Lantern Smile Studio", city: "Nashville" },
  { name: "Harborlight Dental", city: "Portland" },
  { name: "Kindred Tooth Co.", city: "Columbus" },
  { name: "Sable & Pine Dental", city: "Boise" },
  { name: "Millwork Family Dental", city: "Grand Rapids" },
  { name: "Clearhour Dental", city: "Raleigh" },
  { name: "Lowcountry Dental Studio", city: "Charleston" },
  { name: "Fieldnote Dental", city: "Madison" },
];

const TOPICS: Record<Brand, string[]> = {
  "hvac-digitals": [
    "What the map pack does to HVAC websites",
    "A teardown pattern on contractor sites",
    "Review velocity, not just review count",
    "The service page Google actually ranks",
  ],
  morosoft: [
    "Shipping the lead tracker cleanup",
    "What we automated in the teardown draft",
    "Notes from a week of agent runs",
  ],
  personal: [
    "Hiring bots on a small team",
    "A note on follow-up speed",
    "What I look at before a first call",
  ],
};

const BRAND_LABEL: Record<Brand, string> = {
  "hvac-digitals": "HVAC Digitals",
  morosoft: "Morosoft",
  personal: "Nauman",
};

const ROCKET_TASKS = [
  "Deduped dental rows in the lead tracker",
  "Attached ad-spend notes to this week's HVAC leads",
  "Flagged leads missing a mobile number",
  "Pulled last month's reply notes into the tracker",
  "Checked warmup on the sending domain",
  "Sorted the Phoenix HVAC list by product fit",
];

const DEV_TASKS: { title: string; detail: string }[] = [
  {
    title: "Adjusted product-fit weights for mobile-only shops",
    detail: "Shipped a scoring tweak Prospector picks up on the next run.",
  },
  {
    title: "Fixed the teardown header clipping long names",
    detail: "Auditor pages were cutting business names at the fold.",
  },
  {
    title: "Added a sheet column for Instagram handles",
    detail: "Prospector can write the handle beside the other social fields.",
  },
  {
    title: "Sped up the duplicate check on the lead tracker",
    detail: "Rocket's dedupe pass was timing out on the dental tab.",
  },
  {
    title: "Patched the email warmup pause alert",
    detail: "Outreach now records a failed run instead of retrying a paused domain.",
  },
];

const FAILURES: Record<AgentId, { title: string; detail: string }> = {
  prospector: {
    title: "Sweep stopped before the tracker write",
    detail: "The maps results page stopped responding halfway through the city.",
  },
  auditor: {
    title: "Teardown draft did not finish",
    detail: "The places lookup returned an empty profile, so the page was abandoned.",
  },
  outreach: {
    title: "Sending paused",
    detail: "The HVAC Digitals domain is in warmup. Nothing went out.",
  },
  "linkedin-outreach": {
    title: "LinkedIn session expired",
    detail: "The run stopped before any notes were sent.",
  },
  "content-creator": {
    title: "Draft abandoned",
    detail: "The image pass failed and the caption was left unfinished.",
  },
  "instagram-hvac": {
    title: "Instagram lookup blocked",
    detail: "The profile grid did not load. No DMs were sent.",
  },
  rocket: {
    title: "Tracker edit did not save",
    detail: "The sheet was locked by another edit, so Rocket left the rows unchanged.",
  },
  developer: {
    title: "Build failed",
    detail: "Typecheck failed on the scoring change. Nothing shipped.",
  },
};

function takeBusinesses(rng: () => number, pool: readonly Business[], count: number): Business[] {
  if (count <= 0) return [];
  const start = Math.floor(rng() * pool.length);
  return Array.from({ length: Math.min(count, pool.length) }, (_, index) => pool[(start + index) % pool.length]);
}

function atClock(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  rng: () => number,
): Date {
  const extra = Math.floor(rng() * 6);
  let nextMinute = minute + extra;
  let nextHour = hour;
  if (nextMinute > 59) {
    nextMinute -= 60;
    nextHour += 1;
  }
  return zonedDateTime(year, month, day, nextHour, nextMinute);
}

function metrics(input: Partial<Record<MetricKey, number>>): Partial<Record<MetricKey, number>> {
  const out: Partial<Record<MetricKey, number>> = {};
  for (const [key, value] of Object.entries(input) as [MetricKey, number][]) {
    if (value > 0) out[key] = value;
  }
  return out;
}

function outcome(replies: number, meetings: number): string {
  const replyText = replies === 0 ? "No replies yet" : replies === 1 ? "1 reply" : `${replies} replies`;
  const meetingText =
    meetings === 0 ? "no meeting booked" : meetings === 1 ? "1 meeting booked" : `${meetings} meetings booked`;
  return `${replyText}, ${meetingText}.`;
}

interface DraftRun {
  id: string;
  agentId: AgentId;
  at: Date;
  durationSec: number;
  status: "success" | "failure" | "partial";
  title: string;
  detail: string;
  metrics: Partial<Record<MetricKey, number>>;
  vertical?: Vertical;
  brand?: Brand;
}

function toRun(draft: DraftRun): AgentRun {
  return {
    id: draft.id,
    agentId: draft.agentId,
    startedAt: draft.at.toISOString(),
    durationSec: draft.durationSec,
    status: draft.status,
    title: draft.title,
    detail: draft.detail,
    metrics: draft.metrics,
    vertical: draft.vertical,
    brand: draft.brand,
  };
}

export function buildSampleRuns(now: Date): AgentRun[] {
  const today = startOfZonedDay(now);
  const runs: AgentRun[] = [];

  for (let ago = 64; ago >= 0; ago -= 1) {
    const dayStart = addZonedDays(today, -ago);
    const parts = zonedParts(dayStart);
    const key = dayKey(dayStart);
    const weekday = weekdayIndex(dayStart);
    const weekend = weekday === 0 || weekday === 6;
    const rng = mulberry32(hashString(`hvac-digitals-sample-v1:${key}`));
    const dayRuns: DraftRun[] = [];

    const hvacLeads = weekend ? randInt(rng, 1, 3) : randInt(rng, 4, 8);
    const dentalLeads = weekend ? randInt(rng, weekday === 0 ? 0 : 1, 2) : randInt(rng, 2, 5);
    const leads = hvacLeads + dentalLeads;
    const scored = Math.min(leads, Math.max(leads > 0 ? 1 : 0, Math.round(leads * (0.78 + rng() * 0.14))));
    const mobile = Math.min(scored, Math.round(scored * (0.62 + rng() * 0.2)));
    const social = Math.min(scored, Math.round(scored * (0.5 + rng() * 0.22)));
    const fit = Math.min(scored, Math.round(scored * (0.28 + rng() * 0.22)));
    const teardownTarget = leads < 2 ? (rng() < 0.5 ? leads : 0) : Math.max(1, Math.round(leads * (0.4 + rng() * 0.16)));
    const teardowns = Math.min(leads, teardownTarget);
    const outreachBudget = Math.min(teardowns, Math.max(teardowns > 0 ? 1 : 0, Math.round(teardowns * (0.62 + rng() * 0.2))));
    let emails = Math.min(outreachBudget, weekend ? randInt(rng, 0, 1) : randInt(rng, 1, 3));
    let linkedin = Math.min(outreachBudget - emails, weekend ? randInt(rng, 0, 1) : randInt(rng, 0, 2));
    let instagram = Math.min(outreachBudget - emails - linkedin, !weekend && rng() < 0.55 ? 1 : 0);
    if (emails + linkedin + instagram < outreachBudget) {
      emails += outreachBudget - emails - linkedin - instagram;
    }
    const linkedinDay = !weekend && (weekday === 1 || weekday === 2 || weekday === 4 || weekday === 5);
    if (linkedinDay && linkedin === 0 && outreachBudget > 0) {
      if (emails > 0) emails -= 1;
      else if (instagram > 0) instagram -= 1;
      linkedin = 1;
    }
    const replies = Math.min(emails + linkedin + instagram, Math.round((emails + linkedin + instagram) * (0.12 + rng() * 0.18)));
    const meetings = Math.min(replies, replies > 0 && rng() < 0.4 ? 1 : 0);

    const [hvacScored, dentalScored] = allocate(scored, [hvacLeads, dentalLeads]);
    const [hvacMobile, dentalMobile] = allocate(mobile, [hvacScored, dentalScored]);
    const [hvacSocial, dentalSocial] = allocate(social, [hvacScored, dentalScored]);
    const [hvacFit, dentalFit] = allocate(fit, [hvacScored, dentalScored]);
    const [hvacTear, dentalTear] = allocate(teardowns, [hvacLeads, dentalLeads]);
    const [emailReplies, linkedinReplies, instagramReplies] = allocate(replies, [emails, linkedin, instagram]);
    const [emailMeetings, linkedinMeetings, instagramMeetings] = allocate(meetings, [
      emailReplies,
      linkedinReplies,
      instagramReplies,
    ]);

    const addProspector = (vertical: Vertical, found: number, scoredCount: number, mobileCount: number, socialCount: number, fitCount: number, hour: number, minute: number) => {
      if (found <= 0) return;
      const pool = vertical === "hvac" ? HVAC : DENTAL;
      const chosen = takeBusinesses(rng, pool, Math.min(found, 3));
      const label = vertical === "hvac" ? "HVAC" : "dental";
      dayRuns.push({
        id: `sample-prospector-${vertical}-${key}`,
        agentId: "prospector",
        at: atClock(parts.year, parts.month, parts.day, hour, minute, rng),
        durationSec: randInt(rng, 360, 840),
        status: "success",
        title: found === 1 ? `${chosen[0].name}` : `${found} ${label} leads · ${chosen[0].city}`,
        detail: `Wrote ${found} ${label} ${found === 1 ? "lead" : "leads"} to the tracker. ${scoredCount} scored, ${mobileCount} with a mobile number, ${socialCount} with a social profile, ${fitCount} matched a current offer.`,
        vertical,
        metrics: metrics({
          leadsFound: found,
          leadsScored: scoredCount,
          mobileChecked: mobileCount,
          socialProfiles: socialCount,
          productFit: fitCount,
        }),
      });
    };

    addProspector("hvac", hvacLeads, hvacScored, hvacMobile, hvacSocial, hvacFit, 0, 20);
    addProspector("dental", dentalLeads, dentalScored, dentalMobile, dentalSocial, dentalFit, 0, 45);

    const addAuditor = (vertical: Vertical, count: number, hour: number, minute: number) => {
      if (count <= 0) return;
      const pool = vertical === "hvac" ? HVAC : DENTAL;
      const chosen = takeBusinesses(rng, pool, Math.min(count, 3));
      dayRuns.push({
        id: `sample-auditor-${vertical}-${key}`,
        agentId: "auditor",
        at: atClock(parts.year, parts.month, parts.day, hour, minute, rng),
        durationSec: randInt(rng, 480, 1200),
        status: "success",
        title: count === 1 ? `Teardown · ${chosen[0].name}` : `Teardowns · ${chosen[0].name} + ${count - 1}`,
        detail: `One-page Google visibility ${count === 1 ? "teardown" : "teardowns"} for ${previewNames(chosen.map((business) => business.name))}.`,
        vertical,
        metrics: { teardowns: count },
      });
    };

    addAuditor("hvac", hvacTear, 1, 5);
    addAuditor("dental", dentalTear, 1, 22);

    if (emails > 0 || emailReplies > 0 || emailMeetings > 0) {
      const named = [
        ...takeBusinesses(rng, HVAC, Math.min(2, emails)),
        ...takeBusinesses(rng, DENTAL, 1),
      ];
      dayRuns.push({
        id: `sample-outreach-${key}`,
        agentId: "outreach",
        at: atClock(parts.year, parts.month, parts.day, 1, 40, rng),
        durationSec: randInt(rng, 180, 540),
        status: "success",
        title: emails === 1 ? `Email · ${named[0]?.name ?? "one lead"}` : `Email · ${emails} sends`,
        detail: `First-touch email from the HVAC Digitals domain${named.length ? ` to ${previewNames(named.map((business) => business.name))}` : ""}. ${outcome(emailReplies, emailMeetings)}`,
        metrics: metrics({ emailsSent: emails, replies: emailReplies, meetings: emailMeetings }),
      });
    }

    if (linkedin > 0 || linkedinReplies > 0 || linkedinMeetings > 0) {
      const named = takeBusinesses(rng, HVAC, 1)[0];
      dayRuns.push({
        id: `sample-linkedin-${key}`,
        agentId: "linkedin-outreach",
        at: atClock(parts.year, parts.month, parts.day, 1, 52, rng),
        durationSec: randInt(rng, 240, 720),
        status: "success",
        title: linkedin === 1 ? `LinkedIn · ${named.name}` : `LinkedIn · ${linkedin} notes`,
        detail: `Short notes from Nauman's profile. ${outcome(linkedinReplies, linkedinMeetings)}`,
        metrics: metrics({ linkedinSent: linkedin, replies: linkedinReplies, meetings: linkedinMeetings }),
      });
    }

    const lookups = weekend ? (rng() < 0.55 ? randInt(rng, 2, 5) : 0) : randInt(rng, 3, 8);
    const reels = !weekend && rng() < 0.28 ? 1 : 0;
    if (lookups > 0 || instagram > 0 || instagramReplies > 0) {
      const named = takeBusinesses(rng, HVAC, 1)[0];
      dayRuns.push({
        id: `sample-instagram-${key}`,
        agentId: "instagram-hvac",
        at: atClock(parts.year, parts.month, parts.day, 2, 2, rng),
        durationSec: randInt(rng, 300, 900),
        status: "success",
        title: instagram > 0 ? `Instagram · ${named.name}` : `Instagram lookup · ${named.city}`,
        detail: [
          `Checked ${lookups} HVAC ${lookups === 1 ? "profile" : "profiles"} around ${named.city}.`,
          instagram > 0 ? `Sent ${instagram} ${instagram === 1 ? "DM" : "DMs"}.` : "",
          reels > 0 ? `Logged ${reels} ${reels === 1 ? "reel" : "reels"}.` : "",
          outcome(instagramReplies, instagramMeetings),
        ]
          .filter(Boolean)
          .join(" "),
        metrics: metrics({
          instagramLookups: lookups,
          instagramOutreach: instagram,
          reels,
          replies: instagramReplies,
          meetings: instagramMeetings,
        }),
      });
    }

    const draftCount = weekend ? (rng() < 0.45 ? 1 : 0) : randInt(rng, 1, 2);
    const brands: Brand[] = ["hvac-digitals", "morosoft", "personal"];
    const firstBrand = pickOne(rng, brands);
    for (let index = 0; index < draftCount; index += 1) {
      const brand = brands[(brands.indexOf(firstBrand) + index) % brands.length];
      const published = index === 0 && rng() < 0.62;
      dayRuns.push({
        id: `sample-content-${index}-${key}`,
        agentId: "content-creator",
        at: atClock(parts.year, parts.month, parts.day, index === 0 ? 1 : 9, index === 0 ? 32 : 15, rng),
        durationSec: randInt(rng, 480, 1500),
        status: "success",
        title: `${published ? "Published" : "Draft"} · ${BRAND_LABEL[brand]}`,
        detail: `${pickOne(rng, TOPICS[brand])}. ${published ? `Posted to ${BRAND_LABEL[brand]}.` : "Held for a quick look before it goes out."}`,
        brand,
        metrics: metrics({ postsDrafted: 1, postsPublished: published ? 1 : 0 }),
      });
    }

    if (!weekend) {
      const tasks = randInt(rng, 1, 3);
      dayRuns.push({
        id: `sample-rocket-${key}`,
        agentId: "rocket",
        at: atClock(parts.year, parts.month, parts.day, 11, 5, rng),
        durationSec: randInt(rng, 240, 1100),
        status: "success",
        title: pickOne(rng, ROCKET_TASKS),
        detail: `General task, outside the specialist agents. ${tasks} ${tasks === 1 ? "item" : "items"} closed.`,
        metrics: { tasksCompleted: tasks },
      });
    }

    if (weekday === 1 || weekday === 3 || weekday === 5) {
      const task = pickOne(rng, DEV_TASKS);
      dayRuns.push({
        id: `sample-developer-${key}`,
        agentId: "developer",
        at: atClock(parts.year, parts.month, parts.day, 15, 40, rng),
        durationSec: randInt(rng, 1200, 4200),
        status: "success",
        title: task.title,
        detail: task.detail,
        metrics: { changesShipped: 1 },
      });
    }

    if ((!weekend && rng() < 0.26) || (weekend && rng() < 0.08)) {
      const agentId = pickOne(rng, [
        "prospector",
        "auditor",
        "outreach",
        "linkedin-outreach",
        "content-creator",
        "instagram-hvac",
        "rocket",
        "developer",
      ] as const);
      const failure = FAILURES[agentId];
      dayRuns.push({
        id: `sample-failure-${agentId}-${key}`,
        agentId,
        at: atClock(parts.year, parts.month, parts.day, 1, 58, rng),
        durationSec: randInt(rng, 40, 240),
        status: "failure",
        title: failure.title,
        detail: failure.detail,
        metrics: {},
      });
    }

    const successful = dayRuns.filter((run) => run.status === "success");
    if (successful.length > 0 && rng() < 0.16) {
      const chosen = successful[Math.floor(rng() * successful.length)];
      chosen.status = "partial";
      chosen.detail = `${chosen.detail} Finished with gaps.`;
    }

    for (const draft of dayRuns) {
      if (draft.at.getTime() <= now.getTime()) runs.push(toRun(draft));
    }
  }

  return runs;
}
