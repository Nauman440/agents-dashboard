import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { ContentCalendar } from "@/components/content-calendar";
import { DataError } from "@/components/report-ui";
import { assertRequestAuth } from "@/lib/auth-request";
import { isSheetsSource } from "@/lib/data";
import {
  instagramHref,
  parseInstagramQuery,
  prepareInstagram,
  type InstagramAccount,
  type InstagramStatus,
  type PreparedInstagram,
} from "@/lib/data/instagram-growth";
import { safeSheetError } from "@/lib/data/sheet-errors";
import { loadInstagramGrowth } from "@/lib/data/sheets";
import { formatNumber } from "@/lib/format";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function InstagramGrowthScreen({
  searchParams,
}: {
  searchParams: Promise<{
    view?: string | string[];
    day?: string | string[];
    week?: string | string[];
    status?: string | string[];
    state?: string | string[];
    q?: string | string[];
  }>;
}) {
  await connection();
  await assertRequestAuth();
  const params = await searchParams;
  const query = parseInstagramQuery({
    view: first(params.view),
    day: first(params.day),
    week: first(params.week),
    status: first(params.status),
    state: first(params.state),
    q: first(params.q),
  });
  if (!isSheetsSource(process.env.METRICS_SOURCE)) return <SheetRequired />;
  let prepared: PreparedInstagram | null = null;
  let message = "";
  try {
    const data = await loadInstagramGrowth(process.env);
    prepared = prepareInstagram(data, query);
  } catch (error) {
    unstable_rethrow(error);
    message = safeSheetError(error);
  }
  if (!prepared) return <DataError message={message} live />;
  return <InstagramBoard prepared={prepared} />;
}

function SheetRequired() {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Instagram Growth</h1>
      <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
        This page shows the Instagram follow and comment log from the live Google Sheet. It stays empty while the dashboard is showing sample numbers.
      </p>
    </section>
  );
}

function InstagramBoard({ prepared }: { prepared: PreparedInstagram }) {
  const { query } = prepared;
  const weekly = query.view === "weekly";
  const followed = prepared.events.filter((event) => event.action === "followed");
  const liked = prepared.events.filter((event) => event.action === "liked");
  const commented = prepared.events.filter((event) => event.action === "commented");
  const skipped = prepared.events.filter((event) => event.action === "skipped");
  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Instagram Growth</h1>
        <p className="mt-3 text-base leading-7 text-muted sm:text-lg">
          Pick a day to see what the Instagram bot did: who it followed, which posts it commented on, and who was added to the list.
        </p>
        <p className="mt-3 text-lg font-semibold leading-8">{prepared.summary}</p>
        <p className="mt-2 text-sm text-muted">Days follow Pakistan time. Action times are US Central.</p>
      </header>

      {weekly ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-2">
            <NavButton href={instagramHref(query, { week: prepared.previousWeek })} label="Previous week" />
            <NavButton href={instagramHref(query, { week: prepared.nextWeek })} label="Next week" />
          </div>
          <p className="text-2xl font-semibold">{prepared.heading}</p>
          <NavButton href={instagramHref(query, { view: "daily", day: prepared.today })} label="Back to today" />
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2" role="navigation" aria-label="Choose a day">
            <ViewButton href={instagramHref(query, { view: "daily", day: prepared.today })} active={prepared.day === prepared.today} label="Today" detail="What happened today" />
            <ViewButton href={instagramHref(query, { view: "daily", day: prepared.yesterday })} active={prepared.day === prepared.yesterday} label="Yesterday" detail="What happened yesterday" />
          </div>
          <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2">
              <NavButton href={instagramHref(query, { day: prepared.previousDay })} label="Previous day" />
              <NavButton href={instagramHref(query, { day: prepared.nextDay })} label="Next day" />
            </div>
            <p className="text-2xl font-semibold">{prepared.heading}</p>
          </div>
          <ContentCalendar
            selectedDay={prepared.day}
            today={prepared.today}
            month={prepared.calendarMonth}
            counts={prepared.activityCounts}
            dayPath="/instagram"
            dayQuery={{
              ...(query.status !== "all" ? { status: query.status } : {}),
              ...(query.state ? { state: query.state } : {}),
              ...(query.q ? { q: query.q } : {}),
            }}
            countNoun="log"
            hint="Days with Instagram activity show a count. Tap a day to open it."
          />
        </div>
      )}

      <p className="text-base">
        <a href={instagramHref(query, weekly ? { view: "daily", day: prepared.day } : { view: "weekly", week: prepared.week })} className="font-semibold underline">
          {weekly ? "Back to the day report" : "See the whole week"}
        </a>
      </p>

      {weekly ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7" role="navigation" aria-label="Days this week">
          {prepared.days.map((day) => (
            <a
              key={day.day}
              href={instagramHref(query, { view: "daily", day: day.day })}
              className="rounded-2xl border border-line bg-surface px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
            >
              <span className="block text-base font-semibold">{day.label}</span>
              <span className="mt-1 block text-sm text-muted">{day.followed} followed</span>
              <span className="block text-sm text-muted">{day.commented} commented</span>
              <span className="block text-sm text-muted">{day.added} added</span>
            </a>
          ))}
        </div>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">What the bot did</h2>
        {prepared.events.length === 0 && prepared.added.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">{prepared.emptyMessage}</p>
        ) : (
          <>
            <ActionGroup title="Followed" events={followed} empty="No companies were followed." />
            <ActionGroup title="Liked" events={liked} empty="No posts were liked." />
            <ActionGroup title="Commented" events={commented} empty="No posts were commented on." showComment />
            <ActionGroup title="Skipped" events={skipped} empty="No companies were skipped." />
            <div className="space-y-3">
              <h3 className="text-xl font-semibold">Added to list</h3>
              {prepared.added.length === 0 ? (
                <p className="rounded-2xl border border-line bg-surface p-5 text-base">No companies were added to the list.</p>
              ) : (
                prepared.added.map((account) => (
                  <article key={`${account.business}-${account.handle}`} className="rounded-2xl border border-line bg-surface p-5">
                    <p className="text-lg font-semibold">{account.business || "Unnamed business"}</p>
                    <p className="mt-1 text-base text-muted">
                      {account.handle || "No Instagram handle"}
                      {placeOf(account) ? ` · ${placeOf(account)}` : ""}
                    </p>
                  </article>
                ))
              )}
            </div>
          </>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Where the list stands</h2>
        <p className="text-base leading-7 text-muted">
          These counts are for the whole list, not just the day above. “Followed in total” includes companies that were later commented on. “Followed, comment still to come” is only the companies that have been followed and do not have a comment yet.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <CountTile label="Companies on the list" value={formatNumber(prepared.totals.accounts)} />
          <CountTile label="Commented on" value={formatNumber(prepared.totals.commented)} />
          <CountTile label="Followed, comment still to come" value={formatNumber(prepared.totals.followedWaitingComment)} />
          <CountTile label="Followed in total" value={formatNumber(prepared.totals.followedTotal)} />
          <CountTile label="Waiting for the bot to follow" value={formatNumber(prepared.totals.waiting)} />
          <CountTile label="Skipped" value={formatNumber(prepared.totals.skipped)} />
          <CountTile label="Followers" value={prepared.followersLine} />
        </div>
      </section>

      {prepared.followersTracked ? (
        <section className="rounded-2xl border border-line bg-surface p-5">
          <h2 className="text-2xl font-semibold">Follower trend</h2>
          <ul className="mt-3 space-y-2">
            {prepared.stats.map((point) => (
              <li key={point.day} className="text-base">
                {point.day}: {point.followers ?? "—"} followers, {point.following ?? "—"} following, {point.posts ?? "—"} posts
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">All accounts</h2>
        <p className="text-base leading-7 text-muted">
          Commented means the bot already left a comment. Followed, comment still to come means the follow is done and the comment is next. Waiting for the bot to follow means the company is on the list and has not been followed yet.
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" role="navigation" aria-label="Instagram status">
          {prepared.statusCounts.map((item) => (
            <a
              key={item.status}
              href={instagramHref(query, { status: item.status })}
              aria-current={query.status === item.status ? "true" : undefined}
              className={`rounded-2xl border px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
                query.status === item.status ? "border-ink bg-ink text-bg" : "border-line bg-surface"
              }`}
            >
              <span className="block text-base font-semibold">{item.label}</span>
              <span className="mt-1 block font-mono text-2xl tabular-nums">{formatNumber(item.count)}</span>
            </a>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3" role="navigation" aria-label="State">
          {prepared.stateCounts.map((item) => (
            <a
              key={item.state || "all"}
              href={instagramHref(query, { state: item.state })}
              aria-current={query.state === item.state ? "true" : undefined}
              className={`rounded-2xl border px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
                query.state === item.state ? "border-ink bg-ink text-bg" : "border-line bg-surface"
              }`}
            >
              <span className="block text-base font-semibold">{item.state || "All states"}</span>
              <span className="mt-1 block font-mono text-2xl tabular-nums">{formatNumber(item.count)}</span>
            </a>
          ))}
        </div>
        <form action="/instagram" method="get" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-end">
          {query.view === "weekly" ? <input type="hidden" name="view" value="weekly" /> : null}
          {query.view === "weekly" && query.week ? <input type="hidden" name="week" value={query.week} /> : null}
          {query.view !== "weekly" && query.day ? <input type="hidden" name="day" value={query.day} /> : null}
          {query.status !== "all" ? <input type="hidden" name="status" value={query.status} /> : null}
          {query.state ? <input type="hidden" name="state" value={query.state} /> : null}
          <label className="block flex-1 text-base font-medium">
            Search by business name
            <input
              name="q"
              defaultValue={query.q}
              className="mt-2 w-full rounded-xl border border-line bg-bg px-4 py-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
            />
          </label>
          <button type="submit" className="rounded-full bg-ink px-5 py-3 text-base font-medium text-bg">
            Search
          </button>
        </form>
        {prepared.accounts.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">No accounts match this search.</p>
        ) : (
          prepared.accounts.map((account) => <AccountCard key={`${account.business}-${account.handle}`} account={account} />)
        )}
      </section>
    </div>
  );
}

function placeOf(account: { city: string; state: string }): string {
  return [account.city, account.state].filter(Boolean).join(", ");
}

function ActionGroup({
  title,
  events,
  empty,
  showComment = false,
}: {
  title: string;
  events: PreparedInstagram["events"];
  empty: string;
  showComment?: boolean;
}) {
  return (
    <div className="space-y-3">
      <h3 className="text-xl font-semibold">{title}</h3>
      {events.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-5 text-base">{empty}</p>
      ) : (
        events.map((event, index) => (
          <article key={`${event.business}-${event.action}-${index}`} className="rounded-2xl border border-line bg-surface p-5">
            <p className="text-lg font-semibold">{event.business || "Unnamed business"}</p>
            <p className="mt-1 text-base text-muted">
              {event.handle || "No Instagram handle"}
              {placeOf(event) ? ` · ${placeOf(event)}` : ""}
              {event.timeLabel ? ` · ${event.timeLabel}` : ""}
            </p>
            {showComment && event.comment ? <p className="mt-3 text-base leading-7">“{event.comment}”</p> : null}
            {event.action === "skipped" ? <p className="mt-3 text-base leading-7">The profile could not be opened.</p> : null}
            <div className="mt-4 flex flex-wrap gap-3">
              {event.postUrl ? <ActionLink href={event.postUrl} label="View post" /> : null}
              {event.profileUrl ? <ActionLink href={event.profileUrl} label="View profile" /> : null}
            </div>
          </article>
        ))
      )}
    </div>
  );
}

function AccountCard({ account }: { account: InstagramAccount }) {
  const place = placeOf(account);
  return (
    <article className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h3 className="text-2xl font-semibold">{account.business || "Unnamed business"}</h3>
          <p className="mt-1 text-base text-muted">{account.handle || "No Instagram handle"}</p>
          <p className="mt-1 text-base text-muted">{place || "Town not listed"}</p>
        </div>
        <span className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${statusClass(account.status)}`}>{account.statusLabel}</span>
      </div>
      <details className="mt-4 border-t border-line pt-3">
        <summary className="cursor-pointer list-none py-2 text-base font-semibold [&::-webkit-details-marker]:hidden">More details</summary>
        <div className="mt-3 space-y-3 text-base leading-7">
          {account.comment ? <p>Comment: “{account.comment}”</p> : <p className="text-muted">No comment logged.</p>}
          <div className="flex flex-wrap gap-3">
            {account.postUrl ? <ActionLink href={account.postUrl} label="View post" /> : null}
            {account.profileUrl ? <ActionLink href={account.profileUrl} label="View profile" /> : null}
            {account.website ? <ActionLink href={account.website} label="Visit website" /> : null}
          </div>
          {account.email ? <p>Email: {account.email}</p> : null}
          {account.phone ? <p>Phone: {account.phone}</p> : null}
          {account.notes ? <p>Notes: {account.notes}</p> : null}
          {account.leftover ? <p>Other log notes: {account.leftover}</p> : null}
          {account.actionsText && account.events.length === 0 ? <p>Original log: {account.actionsText}</p> : null}
        </div>
      </details>
    </article>
  );
}

function ActionLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-base font-semibold text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
    >
      {label}
    </a>
  );
}

function ViewButton({ href, active, label, detail }: { href: string; active: boolean; label: string; detail: string }) {
  return (
    <a
      href={href}
      aria-current={active ? "true" : undefined}
      className={`rounded-2xl border px-5 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
        active ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink"
      }`}
    >
      <span className="block text-lg font-semibold">{label}</span>
      <span className={`mt-1 block text-sm ${active ? "text-bg/80" : "text-muted"}`}>{detail}</span>
    </a>
  );
}

function NavButton({ href, label }: { href: string; label: string }) {
  return (
    <a href={href} className="inline-flex min-h-11 items-center rounded-full border border-line bg-bg px-4 text-base font-semibold">
      {label}
    </a>
  );
}

function CountTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-5 py-4">
      <p className="text-base font-semibold">{label}</p>
      <p className="mt-2 font-mono text-3xl tabular-nums">{value}</p>
    </div>
  );
}

function statusClass(status: InstagramStatus): string {
  if (status === "commented") return "bg-good-bg text-good";
  if (status === "followed") return "bg-accent-soft text-ink";
  if (status === "queued") return "bg-warn-bg text-warn";
  if (status === "skipped") return "bg-bad-bg text-bad";
  return "bg-line text-ink";
}
