import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { ContentCalendar } from "@/components/content-calendar";
import { DataError } from "@/components/report-ui";
import { assertRequestAuth } from "@/lib/auth-request";
import { isSheetsSource } from "@/lib/data";
import {
  eventSentence,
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
  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Instagram Growth</h1>
        <p className="mt-3 text-base leading-7 text-muted sm:text-lg">
          This is the Instagram work: who was followed, which posts got a comment, and who is still waiting.
        </p>
        <p className="mt-3 text-lg font-semibold">{prepared.summary}</p>
        <p className="mt-2 text-sm text-muted">Days follow Pakistan time. Action times are US Central.</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2" role="navigation" aria-label="Daily or weekly">
        <ViewButton href={instagramHref(query, { view: "daily", day: prepared.day })} active={!weekly} label="Daily" detail="One day at a time" />
        <ViewButton href={instagramHref(query, { view: "weekly", week: prepared.week })} active={weekly} label="Weekly" detail="Monday to Sunday" />
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <NavButton href={instagramHref(query, weekly ? { week: prepared.previousWeek } : { day: prepared.previousDay })} label={weekly ? "Previous week" : "Previous day"} />
          <NavButton href={instagramHref(query, weekly ? { week: prepared.nextWeek } : { day: prepared.nextDay })} label={weekly ? "Next week" : "Next day"} />
        </div>
        <p className="text-2xl font-semibold">{prepared.heading}</p>
        <NavButton href={instagramHref(query, weekly ? { week: prepared.thisWeek } : { day: prepared.today })} label={weekly ? "This week" : "Today"} />
      </div>

      {weekly ? null : (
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
      )}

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

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <CountTile label="Accounts on the list" value={formatNumber(prepared.totals.accounts)} />
        <CountTile label="Followed" value={formatNumber(prepared.totals.followed)} />
        <CountTile label="Commented" value={formatNumber(prepared.totals.commented)} />
        <CountTile label="Waiting to be followed" value={formatNumber(prepared.totals.waiting)} />
        <CountTile label="Skipped" value={formatNumber(prepared.totals.skipped)} />
        <CountTile label="Followers" value={prepared.followersLine} />
      </div>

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
        <h2 className="text-2xl font-semibold">What happened</h2>
        {prepared.events.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">{prepared.emptyMessage}</p>
        ) : (
          prepared.events.map((event, index) => (
            <article key={`${event.business}-${event.action}-${index}`} className="rounded-2xl border border-line bg-surface p-5">
              <p className="text-lg font-semibold">{eventSentence(event, event.business)}</p>
              <p className="mt-2 text-base text-muted">
                {event.handle}
                {event.timeLabel ? ` · ${event.timeLabel}` : ""}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                {event.postUrl ? <ActionLink href={event.postUrl} label="View post" /> : null}
                {event.profileUrl ? <ActionLink href={event.profileUrl} label="View profile" /> : null}
              </div>
            </article>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Added to the list</h2>
        {prepared.added.length === 0 ? (
          <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">No accounts were added in this period.</p>
        ) : (
          <ul className="space-y-2">
            {prepared.added.map((account) => (
              <li key={`${account.business}-${account.handle}`} className="rounded-2xl border border-line bg-surface px-5 py-4 text-base">
                {account.business || "Unnamed business"} {account.handle}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">All accounts</h2>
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

function AccountCard({ account }: { account: InstagramAccount }) {
  const place = [account.city, account.state].filter(Boolean).join(", ");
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
