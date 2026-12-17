# Agent Report

Performance report for the bots Nauman runs at HVAC Digitals and Morosoft. It opens with sample data, and the numbers sit behind one adapter so a JSON feed or a Google Sheet can replace them later.

The three views:

- **Overview** — leads found, leads scored, teardowns, outreach, replies, meetings, and posts, with a today / 7 day / 30 day filter and a trend chart.
- **Agents** — Prospector, Auditor, Outreach, LinkedIn Outreach, Content Creator, Instagram HVAC, Rocket, and Developer. Each one shows recent runs, output over the selected range, success / partial / failed, and the last run time.
- **Pipeline** — leads found, teardowns, outreach sent, replies, meetings.

Times are US Central. A run later than “now” is left out, so Today means the day so far.

## Local setup

Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The default range is the last 7 days. Overview, Agents, and Pipeline all render from the sample history. The amber note and the “Sample data” label stay up until a live source is configured.

```bash
npm run verify:sample
npm run lint
npm run build
npm start
```

`npm run build` is the production build (`next build`). No custom output directory and no extra Vercel settings are required.

## Data layer

`MetricsAdapter` in `lib/data/types.ts` has one method, `getRuns(now)`. `lib/data/index.ts` picks the adapter from `METRICS_SOURCE`. Overview, agent, and pipeline numbers are all derived from those runs, so a new source only has to return runs.

| `METRICS_SOURCE` | Adapter | Required variables |
| --- | --- | --- |
| `sample` (default) | `lib/data/sample.ts` | none |
| `json` | `lib/data/json.ts` | `METRICS_JSON_URL` |
| `sheets` | `lib/data/sheets.ts` | `GOOGLE_SHEETS_ID` and one credential below |

Copy `.env.example` to `.env.local` for local work. On Vercel, set the same names in Project Settings → Environment Variables. These are server variables. Do not prefix them with `NEXT_PUBLIC`.

### JSON

`METRICS_JSON_URL` must be an `http` or `https` URL. The body can be any of:

- an array of runs
- an array of lead-tracker rows
- `{ "runs": [ ... ], "leads": [ ... ] }` (either key can be omitted)

`examples/metrics.json` is a small fixture of both shapes. A run looks like this:

```json
{
  "id": "run-1",
  "agentId": "prospector",
  "startedAt": "2026-12-16T14:20:00Z",
  "durationSec": 540,
  "status": "success",
  "title": "6 HVAC leads · Dallas",
  "detail": "Wrote 6 HVAC leads to the tracker.",
  "vertical": "hvac",
  "metrics": { "leadsFound": 6, "leadsScored": 5 }
}
```

`agentId` is one of `prospector`, `auditor`, `outreach`, `linkedin-outreach`, `content-creator`, `instagram-hvac`, `rocket`, `developer`. `status` is `success`, `failure`, or `partial`. `vertical` is `hvac` or `dental`. `brand` on content runs is `hvac-digitals`, `morosoft`, or `personal`.

Metric fields: `leadsFound`, `leadsScored`, `mobileChecked`, `socialProfiles`, `productFit`, `teardowns`, `emailsSent`, `linkedinSent`, `instagramLookups`, `instagramOutreach`, `reels`, `replies`, `meetings`, `postsDrafted`, `postsPublished`, `tasksCompleted`, `changesShipped`.

A lead-tracker row is one business:

```json
{
  "date": "2026-12-16",
  "business": "Summit Air Comfort",
  "vertical": "hvac",
  "score": 8,
  "mobile": "yes",
  "social": "https://instagram.com/summitair",
  "productFit": "high",
  "teardown": "yes",
  "email": "yes",
  "linkedin": "no",
  "instagram": "no",
  "reply": "yes",
  "meeting": "no"
}
```

Those rows are rolled up into daily Prospector, Auditor, Outreach, LinkedIn, and Instagram runs. Content Creator, Rocket, and Developer do not appear unless you also send `runs` for them. `score` above 0 counts as scored. A phone number counts as a mobile check. `low` or blank product fit does not count as a fit. A reply is counted once, on email if an email was sent, otherwise on LinkedIn or Instagram.

### Google Sheet

Set `METRICS_SOURCE=sheets` and `GOOGLE_SHEETS_ID` to the spreadsheet id (the long id in the sheet URL, or the URL itself). `GOOGLE_SHEETS_RANGE` defaults to `Runs!A1:ZZ`. Point it at `Leads!A1:ZZ` if the tab is the lead tracker instead of a run log.

The header row decides which shape it is:

- A run log has `agentId` (or `agent`) plus `startedAt`, `title`, `status`, and any metric columns.
- A lead tracker has `business` (or `company` or `name`) and `date`, plus the lead fields above.

Use one credential:

- **Public sheet.** `GOOGLE_SHEETS_API_KEY`. The sheet has to be visible to anyone on the internet. “Anyone with the link” is not enough for an API key.
- **Private sheet, service account.** Share the sheet with the service account email, then set `GOOGLE_SERVICE_ACCOUNT_EMAIL` and `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`. In Vercel, paste the private key as one line with `\n` for the line breaks.
- **Short-lived token.** `GOOGLE_SHEETS_ACCESS_TOKEN` as a bearer token. Access tokens expire, so this is only useful for a quick check.

A bad sheet, a failed fetch, or a missing variable shows an error on the page instead of silently falling back to sample data. Unset `METRICS_SOURCE`, or set it back to `sample`, to return to the simulated history.

## Deploy on Vercel

The app is a stock Next.js App Router project. Vercel detects that and runs `next build` with no extra configuration.

1. Push this repository to GitHub. A private repository is fine.
2. In Vercel, choose **Add New… → Project** and import the GitHub repository.
3. Leave the framework preset on **Next.js**. Leave Build Command, Output Directory, and Install Command on their defaults.
4. Add environment variables only if you are not using sample data. Production needs the same names as `.env.example`.
5. Deploy. The first screen is the overview, still labeled **Sample data** until `METRICS_SOURCE` changes.

Dark and light mode are the button in the header. The choice is stored in the browser.
