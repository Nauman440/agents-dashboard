import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { ContentCalendar } from "@/components/content-calendar";
import { ReadMorePost } from "@/components/read-more-post";
import { assertRequestAuth } from "@/lib/auth-request";
import { isSheetsSource } from "@/lib/data";
import {
  linkedInHref,
  parseLinkedInQuery,
  prepareLinkedIn,
  type LinkedInComment,
  type LinkedInPerson,
  type PreparedLinkedIn,
} from "@/lib/data/linkedin-outreach";
import { loadLinkedInOutreach } from "@/lib/data/sheets";
import { formatNumber } from "@/lib/format";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function LinkedInOutreachScreen({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string | string[];
    day?: string | string[];
    week?: string | string[];
    industry?: string | string[];
    status?: string | string[];
    q?: string | string[];
  }>;
}) {
  await connection();
  await assertRequestAuth();
  const params = await searchParams;
  const query = parseLinkedInQuery({
    view: first(params.view),
    day: first(params.day),
    week: first(params.week),
    industry: first(params.industry),
    status: first(params.status),
    q: first(params.q),
  });
  if (!isSheetsSource(process.env.METRICS_SOURCE)) return <SheetRequired />;
  let loaded: Awaited<ReturnType<typeof loadLinkedInOutreach>> | null = null;
  try {
    loaded = await loadLinkedInOutreach(process.env);
  } catch (error) {
    unstable_rethrow(error);
    loaded = { ok: false, message: "The LinkedIn tracker could not be read right now." };
  }
  if (!loaded.ok) return <Unavailable message={loaded.message} />;
  return <LinkedInBoard prepared={prepareLinkedIn(loaded, query)} />;
}

function SheetRequired() {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">LinkedIn Outreach</h1>
      <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
        This page shows the LinkedIn connection requests and comments from the live Google Sheet. It stays empty while the dashboard is showing sample numbers.
      </p>
    </section>
  );
}

function Unavailable({ message }: { message: string }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">LinkedIn Outreach</h1>
      <p className="mt-4 max-w-2xl text-base leading-7">{message}</p>
    </section>
  );
}

function LinkedInBoard({ prepared }: { prepared: PreparedLinkedIn }) {
  const { query } = prepared;
  const weekly = query.view === "weekly";
  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">LinkedIn Outreach</h1>
        <p className="mt-3 text-base leading-7 text-muted sm:text-lg">
          Pick a day to see who the LinkedIn bot asked to connect with, and which posts it commented on.
        </p>
        <p className="mt-3 text-lg font-semibold leading-8">{prepared.summary}</p>
        <p className="mt-2 text-sm text-muted">Days follow the US Central date in the tracker. The page opens on today in Pakistan time.</p>
      </header>

      {weekly ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <NavButton href={linkedInHref(query, { week: prepared.previousWeek })} label="Previous week" />
            <NavButton href={linkedInHref(query, { week: prepared.nextWeek })} label="Next week" />
          </div>
          <p className="text-2xl font-semibold">{prepared.heading}</p>
          <NavButton href={linkedInHref(query, { view: "daily", day: prepared.today })} label="Back to today" />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2" role="navigation" aria-label="Choose a day">
            <ViewButton href={linkedInHref(query, { view: "daily", day: prepared.today })} active={prepared.day === prepared.today} label="Today" detail="What happened today" />
            <ViewButton href={linkedInHref(query, { view: "daily", day: prepared.yesterday })} active={prepared.day === prepared.yesterday} label="Yesterday" detail="What happened yesterday" />
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <NavButton href={linkedInHref(query, { day: prepared.previousDay })} label="Previous day" />
              <NavButton href={linkedInHref(query, { day: prepared.nextDay })} label="Next day" />
            </div>
            <p className="text-2xl font-semibold">{prepared.heading}</p>
          </div>
          <ContentCalendar
            selectedDay={prepared.day}
            today={prepared.today}
            month={prepared.calendarMonth}
            counts={prepared.activityCounts}
            dayPath="/linkedin"
            dayQuery={{
              ...(query.industry !== "all" ? { industry: query.industry } : {}),
              ...(query.status !== "all" ? { status: query.status } : {}),
              ...(query.q ? { q: query.q } : {}),
            }}
            countNoun="log"
            hint="Days with LinkedIn activity show a count. Tap a day to open it."
          />
        </div>
      )}

      <p className="text-base">
        <a href={linkedInHref(query, weekly ? { view: "daily", day: prepared.day } : { view: "weekly", week: prepared.week })} className="font-semibold underline">
          {weekly ? "Back to the day report" : "See the whole week"}
        </a>
      </p>

      {weekly ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          {prepared.days.map((day) => (
            <a key={day.day} href={linkedInHref(query, { view: "daily", day: day.day })} className="rounded-2xl border border-line bg-surface px-4 py-3">
              <span className="block text-base font-semibold">{day.label}</span>
              <span className="mt-1 block text-sm text-muted">{day.requests} requests</span>
              <span className="block text-sm text-muted">{day.comments} comments</span>
            </a>
          ))}
        </div>
      ) : null}

      {prepared.followersLine ? (
        <p className="rounded-2xl border border-line bg-surface p-5 text-base">LinkedIn that day: {prepared.followersLine}.</p>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">What the bot did</h2>
        {prepared.requests.length + prepared.comments.length + prepared.accepted.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">{prepared.emptyMessage}</p>
        ) : (
          <>
            <h3 className="text-xl font-semibold">Connection requests sent</h3>
            {prepared.requests.length === 0 ? <Empty text="No connection requests were sent." /> : prepared.requests.map((person) => <PersonCard key={`${person.name}-${person.sentDay}`} person={person} />)}
            <h3 className="text-xl font-semibold">Comments posted</h3>
            {prepared.comments.length === 0 ? <Empty text="No comments were posted." /> : prepared.comments.map((comment, index) => <CommentCard key={`${comment.author}-${index}`} comment={comment} />)}
            <h3 className="text-xl font-semibold">Accepted or replied</h3>
            {prepared.accepted.length === 0 ? <Empty text="No one accepted a request or replied." /> : prepared.accepted.map((person) => <PersonCard key={`${person.name}-accepted`} person={person} />)}
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Where outreach stands</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <CountTile label="People on the list" value={formatNumber(prepared.totals.people)} />
          <CountTile label="Requests sent, waiting" value={formatNumber(prepared.totals.sentWaiting)} />
          <CountTile label="Accepted so far" value={formatNumber(prepared.totals.accepted)} />
          <CountTile label="On hold until the owner is confirmed" value={formatNumber(prepared.totals.hold)} />
          <CountTile label="Already connected" value={formatNumber(prepared.totals.connected)} />
          <CountTile label="Comments posted" value={formatNumber(prepared.totals.comments)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {prepared.industryCounts.map((item) => (
            <a
              key={item.industry}
              href={linkedInHref(query, { industry: item.industry })}
              className={`rounded-2xl border px-5 py-4 ${query.industry === item.industry ? "border-ink bg-ink text-bg" : "border-line bg-surface"}`}
            >
              <span className="block text-lg font-semibold">{item.label}</span>
              <span className="mt-2 block font-mono text-3xl tabular-nums">{formatNumber(item.count)}</span>
            </a>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">All people</h2>
        <p className="text-base leading-7 text-muted">
          Total sent requests includes everyone who was sent a connection request. Pending requests were sent and have not been accepted yet. Accepted requests are the ones people accepted. On hold means the owner still needs to be confirmed. Already connected means no request was needed.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {prepared.statusCounts.map((item) => (
            <a
              key={item.status}
              href={linkedInHref(query, { status: item.status })}
              aria-current={query.status === item.status ? "page" : undefined}
              className={`rounded-2xl border px-5 py-4 ${query.status === item.status ? "border-ink bg-ink text-bg" : "border-line bg-surface"}`}
            >
              <span className="block text-lg font-semibold">{item.label}</span>
              <span className="mt-2 block font-mono text-3xl tabular-nums">{formatNumber(item.count)}</span>
            </a>
          ))}
        </div>
        <form action="/linkedin" method="get" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-end">
          {query.view === "weekly" ? <input type="hidden" name="view" value="weekly" /> : null}
          {query.view !== "weekly" && query.day ? <input type="hidden" name="day" value={query.day} /> : null}
          {query.industry !== "all" ? <input type="hidden" name="industry" value={query.industry} /> : null}
          {query.status !== "all" ? <input type="hidden" name="status" value={query.status} /> : null}
          <label className="block flex-1 text-base font-medium">
            Search by name or business
            <input name="q" defaultValue={query.q} className="mt-2 w-full rounded-xl border border-line bg-bg px-4 py-3 text-base text-ink" />
          </label>
          <button type="submit" className="rounded-full bg-ink px-5 py-3 text-base font-medium text-bg">Search</button>
        </form>
        {prepared.people.length === 0 ? <Empty text={prepared.emptyPeopleMessage} /> : prepared.people.map((person) => <PersonCard key={`${person.name}-${person.business}`} person={person} details />)}
      </section>
    </div>
  );
}

function PersonCard({ person, details = false }: { person: LinkedInPerson; details?: boolean }) {
  const place = [person.town, person.state].filter(Boolean).join(", ");
  return (
    <article className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-2xl font-semibold">{person.name || "Name not listed"}</h3>
          <p className="mt-1 text-base text-muted">{person.business || "Business not listed"}</p>
          <p className="mt-1 text-base text-muted">{[place, person.industry].filter(Boolean).join(" · ") || "Place not listed"}</p>
          {person.sentLabel ? <p className="mt-1 text-base text-muted">Sent {person.sentLabel}</p> : null}
        </div>
        <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold">{person.statusLabel}</span>
      </div>
      {person.profileUrl ? (
        <a href={person.profileUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-base font-semibold text-bg">
          Open LinkedIn profile
        </a>
      ) : null}
      {details ? (
        <details className="mt-4 border-t border-line pt-3">
          <summary className="cursor-pointer py-2 text-base font-semibold">More details</summary>
          <div className="mt-2 space-y-2 text-base leading-7">
            <p>{person.statusHelp}</p>
            {person.title ? <p>Title: {person.title}</p> : null}
            {person.connectionNote ? <p>Connection note: {person.connectionNote}</p> : <p>No connection note.</p>}
            {person.notes ? <p>Notes: {person.notes}</p> : null}
          </div>
        </details>
      ) : null}
    </article>
  );
}

function CommentCard({ comment }: { comment: LinkedInComment }) {
  return (
    <article className="rounded-2xl border border-line bg-surface p-5">
      <h3 className="text-2xl font-semibold">{comment.author || "Author not listed"}</h3>
      <p className="mt-1 text-base text-muted">{[comment.business, comment.place, comment.industry].filter(Boolean).join(" · ")}</p>
      {comment.postedLabel ? <p className="mt-1 text-base text-muted">Posted {comment.postedLabel}</p> : null}
      {comment.postUrl ? (
        <a href={comment.postUrl} target="_blank" rel="noopener noreferrer" className="mt-4 inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-base font-semibold text-bg">
          View post
        </a>
      ) : null}
      <ReadMorePost readable={{ headlineLabel: null, headline: null, text: comment.comment, hashtags: "" }} />
    </article>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-2xl border border-line bg-surface p-5 text-base">{text}</p>;
}

function ViewButton({ href, active, label, detail }: { href: string; active: boolean; label: string; detail: string }) {
  return (
    <a href={href} className={`rounded-2xl border px-5 py-4 ${active ? "border-ink bg-ink text-bg" : "border-line bg-surface"}`}>
      <span className="block text-lg font-semibold">{label}</span>
      <span className={`mt-1 block text-sm ${active ? "text-bg/80" : "text-muted"}`}>{detail}</span>
    </a>
  );
}

function NavButton({ href, label }: { href: string; label: string }) {
  return <a href={href} className="inline-flex min-h-11 items-center rounded-full border border-line bg-bg px-4 text-base font-semibold">{label}</a>;
}

function CountTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-5 py-4">
      <p className="text-base font-semibold">{label}</p>
      <p className="mt-2 font-mono text-3xl tabular-nums">{value}</p>
    </div>
  );
}
