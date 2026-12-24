# Agent Report

Performance report for the bots Nauman runs at HVAC Digitals and Morosoft. It can read a private Google Sheet, or stay on the built-in sample history. Overview, Agents, and Pipeline send counts only. The Leads page, the Social Queue, the Content Creator screen, Instagram Growth, and LinkedIn Outreach, behind the same password, show the working details. Those pages are `Cache-Control: private, no-store` so the CDN does not keep the rows.

The views:

- **Overview** — lead, teardown, outreach, and post counts, plus breakdowns the sheet can support.
- **Leads** — every HVAC and dental business, with a type filter in the URL (`/leads?niche=hvac`).
- **Social Queue** — Facebook and LinkedIn messages from `Social_Queue`, with the words to copy (`/social`).
- **Content Creator** — daily and weekly LinkedIn and Instagram posts from `Content_Queue`, with live post links (`/content`).
- **Instagram Growth** — the separate Instagram Prospects sheet: daily and weekly follows and comments, plus the account list (`/instagram`).
- **LinkedIn Outreach** — the separate LinkedIn tracker: daily connection requests and comments, plus the people list (`/linkedin`).
- **Agents** — Prospector, Auditor, Outreach, LinkedIn Outreach, Instagram HVAC, and Content Creator read a mapped tab. Rocket and Developer have no tab, so they show an empty state.
- **Pipeline** — the same counts as a funnel. The Pipeline sheet itself is separate and shows “no data yet” while it is empty.

Times are US Central.

## Local setup

Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With `METRICS_SOURCE` unset, the sample history loads and the amber sample note stays up. Set `DASHBOARD_PASSWORD` to try the login locally. When that variable is unset, local development stays open. Production does not.

```bash
npm test
npm run lint
npm run build
```

## Login

Every page and API route sits behind `proxy.ts` (Next.js 16’s request middleware). Sign in with the password form, or send HTTP Basic auth (`DASHBOARD_USER` / `DASHBOARD_PASSWORD`). Comparison is constant-time. The session cookie is httpOnly.

| Variable | Required | Purpose |
| --- | --- | --- |
| `DASHBOARD_PASSWORD` | Production | Password. If it is unset in production, the site returns 403. |
| `DASHBOARD_USER` | No | Username. Defaults to `admin`. |

## Environment variables

Copy `.env.example` to `.env.local` for local work. On Vercel, set the same names in Project Settings → Environment Variables for Production (and Preview, if you use it). These are server variables. Do not prefix them with `NEXT_PUBLIC`, and do not commit values.

| Variable | Purpose |
| --- | --- |
| `METRICS_SOURCE` | `sample` (default), `json`, or `sheets`. |
| `GOOGLE_SHEETS_ID` | Spreadsheet id from the sheet URL. No default. The page errors if it is missing. |
| `INSTAGRAM_SHEETS_ID` | Optional. Instagram Prospects spreadsheet id. If unset, the dashboard uses the known Instagram sheet. |
| `LINKEDIN_SHEETS_ID` | Optional. LinkedIn Outreach Tracker spreadsheet id. If unset, the dashboard uses the known LinkedIn sheet. |
| `GOOGLE_SERVICE_ACCOUNT_JSON` | Full service-account key JSON. Alternative to the two variables below. If both styles are set, this one is used. |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | Service account `client_email`. |
| `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY` | Service account `private_key`. Paste it as one line with `\n` for the line breaks. |
| `DASHBOARD_PASSWORD` | Site password. Required in production. |
| `DASHBOARD_USER` | Optional username. Defaults to `admin`. |
| `METRICS_JSON_URL` | Only for `METRICS_SOURCE=json`. |

A missing credential or a failed fetch shows an error and does not fall back to sample numbers. Unset `METRICS_SOURCE`, or set it to `sample`, to use the simulated history.

## Service account

1. In Google Cloud, create or select a project and enable the Google Sheets API.
2. Create a service account (IAM → Service Accounts).
3. Create a JSON key for that account.
4. Share the Google Sheet with the service account email as a Viewer.
5. In Vercel, set `METRICS_SOURCE=sheets` and `GOOGLE_SHEETS_ID` to the id in the sheet URL (`/spreadsheets/d/<id>/`).
6. Set credentials one of two ways:
   - `GOOGLE_SERVICE_ACCOUNT_JSON`: paste the key file’s JSON.
   - or `GOOGLE_SERVICE_ACCOUNT_EMAIL` plus `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`. In the private key, keep the PEM and replace real line breaks with `\n`.
7. Set `DASHBOARD_PASSWORD` to a long password. Set `DASHBOARD_USER` only if you do not want `admin`.
8. Redeploy. The sample banner is gone once the sheet loads.

Do not commit the key file, `.env.local`, or any export of the sheet. The repository is public.

The server requests a read-only token and reads every tab below in one `batchGet`, cached for about five minutes. Only the aggregate object reaches the client.

## What the sheet tabs mean

Header matching lives in `lib/data/sheet-config.ts`. It is case-insensitive and ignores spaces and punctuation. `Score` does not read `Score reason`, `Rating`, or `Visibility score`. `Email` does not read `Email verified`. `Date` does not read `Date sent`.

| Tab | Used for | What is counted |
| --- | --- | --- |
| `HVAC_Leads`, `Dental_Leads` | Prospector, and teardowns for Auditor | Rows, niche from the tab, state, status, score bands (`<=4`, `5-6`, `7-8`, `>=9`) and average score, fit (`Rebuild`, `Retainer`, `Tool`, `Manual`, otherwise `Unknown`), teardowns, email verified, runs ads, best social channel, visibility score average. |
| `Email_Queue` | Outreach | Every row is drafted. `Approved (Yes/No)` is the approved count. Sent is **not tracked** — this tab has no sent column. |
| `Social_Queue` | LinkedIn Outreach and Instagram HVAC | Sent when `Date sent` is filled or `Status` says sent. Otherwise drafted. Trend uses `Date sent`. Rows split by `Channel`. |
| `Content_Queue` | Content Creator | Posts, trended by `Date`, split by `Platform`, `Account`, and `Post type`. |
| `Clients`, `Website_Track`, `Pipeline` | Shown on Overview and Pipeline | `no data yet` while there are no data rows. A later row is counted only. Its cells are not shown. |

`Date added` is the lead date, read in Asia/Karachi. Last touch is a note and is not a date. When at least one lead has a Date added, the overview trend uses it. Leads without one stay in the inventory and out of the trend. When every Date added cell is blank, lead widgets show “no date column in sheet yet”. The Leads page can also filter by Today, Yesterday, Last 7 days, Last 30 days, or All time (`?added=`). Email queue always shows the no-date note. Content and social keep their own dates.

A teardown is ready when `Teardown link` is non-empty or `Status` is `Teardown ready`. The link itself is not stored.

Replies and meetings have no column, so those cards say “Not tracked yet”.

These lead columns are never copied out of the sheet onto Overview, Agents, or Pipeline: Lead ID, Business name, Owner name, Email, Phone, Website, City, Reviews, Rating, Maps rank, Site issues, Score reason, First line, Next step, Rep, LinkedIn URL, Facebook page, Facebook last post, Instagram account, Instagram last post, Platform, Locations, Offer, Platform evidence, Locations source. The same count-only rule covers email subjects and bodies, social messages and profile URLs, and post text, captions, hashtags, and image specs. The password-protected Leads, Social Queue, and Content Creator pages may show those working details.

## JSON source

`METRICS_JSON_URL` must be an `http` or `https` URL. The body can be an array of runs, an array of lead-tracker rows, or `{ "runs": [ ... ], "leads": [ ... ] }`. `examples/metrics.json` is a small fake fixture. That mode still builds the older run report, including the sample-style activity list. Do not point it at an export of the real sheet.

## Deploy on Vercel

The app is a stock Next.js App Router project. Vercel runs `next build` with no extra configuration. Pushing `main` deploys.

1. Import the GitHub repository. Leave the framework preset on Next.js.
2. Add the environment variables above to Production before the first live deploy.
3. Deploy. Until `METRICS_SOURCE=sheets` and the sheet loads, the site shows sample data or, if sheets mode fails, an error with no stand-in numbers.

Dark and light mode are the button in the header. The choice is stored in the browser.
