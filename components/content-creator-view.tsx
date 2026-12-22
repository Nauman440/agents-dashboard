import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { DataError } from "@/components/report-ui";
import { assertRequestAuth } from "@/lib/auth-request";
import { isSheetsSource } from "@/lib/data";
import {
  contentHref,
  engagementLine,
  parseContentQuery,
  prepareContent,
  type ContentPlatform,
  type ContentPost,
  type ContentStatus,
  type PreparedContent,
} from "@/lib/data/content-queue";
import { safeSheetError } from "@/lib/data/sheet-errors";
import { loadContentQueue } from "@/lib/data/sheets";
import { formatNumber } from "@/lib/format";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function ContentCreatorScreen({
  searchParams,
}: {
  searchParams: Promise<{ view?: string | string[]; day?: string | string[]; week?: string | string[] }>;
}) {
  await connection();
  await assertRequestAuth();
  const params = await searchParams;
  const query = parseContentQuery({
    view: first(params.view),
    day: first(params.day),
    week: first(params.week),
  });
  if (!isSheetsSource(process.env.METRICS_SOURCE)) {
    return <SheetRequired />;
  }
  let prepared: PreparedContent | null = null;
  let message = "";
  try {
    const extracted = await loadContentQueue(process.env);
    prepared = prepareContent(extracted, query);
  } catch (error) {
    unstable_rethrow(error);
    message = safeSheetError(error);
  }
  if (!prepared) return <DataError message={message} live />;
  return <ContentBoard prepared={prepared} />;
}

function SheetRequired() {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Content Creator</h1>
      <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
        This page shows the LinkedIn and Instagram posts from the live Google Sheet. It stays empty while the dashboard is showing sample numbers.
      </p>
    </section>
  );
}

function ContentBoard({ prepared }: { prepared: PreparedContent }) {
  const { query } = prepared;
  const weekly = query.view === "weekly";
  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Content Creator</h1>
        <p className="mt-3 text-base leading-7 text-muted sm:text-lg">
          This is what the Content Creator made. Pick a day or a week to see the posts, the live links, and what happened.
        </p>
        <p className="mt-3 text-lg font-semibold">{prepared.summary}</p>
        <p className="mt-2 text-sm text-muted">Days follow Pakistan time.</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-2" role="navigation" aria-label="Daily or weekly">
        <ViewButton href={contentHref(query, { view: "daily", day: prepared.day })} active={!weekly} label="Daily" detail="One day at a time" />
        <ViewButton
          href={contentHref(query, { view: "weekly", week: prepared.week })}
          active={weekly}
          label="Weekly"
          detail="Monday to Sunday"
        />
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-2">
          <NavButton
            href={contentHref(query, weekly ? { week: prepared.previousWeek } : { day: prepared.previousDay })}
            label={weekly ? "Previous week" : "Previous day"}
          />
          <NavButton
            href={contentHref(query, weekly ? { week: prepared.nextWeek } : { day: prepared.nextDay })}
            label={weekly ? "Next week" : "Next day"}
          />
        </div>
        <p className="text-2xl font-semibold">{prepared.heading}</p>
        <NavButton
          href={contentHref(query, weekly ? { week: prepared.thisWeek } : { day: prepared.today })}
          label={weekly ? "This week" : "Today"}
        />
      </div>

      {weekly ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7" role="navigation" aria-label="Days this week">
          {prepared.days.map((day) => (
            <a
              key={day.day}
              href={contentHref(query, { view: "daily", day: day.day })}
              className="rounded-2xl border border-line bg-surface px-4 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
            >
              <span className="block text-base font-semibold">{day.label}</span>
              <span className="mt-1 block font-mono text-2xl tabular-nums">{formatNumber(day.total)}</span>
              <span className="mt-1 block text-sm text-muted">
                {day.linkedin} LinkedIn, {day.instagram} Instagram
              </span>
            </a>
          ))}
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <CountTile label="Posts made" value={formatNumber(prepared.counts.posts)} />
        <CountTile label="LinkedIn posts" value={formatNumber(prepared.counts.linkedin)} />
        <CountTile label="Instagram posts" value={formatNumber(prepared.counts.instagram)} />
        <CountTile label="Posted" value={formatNumber(prepared.counts.posted)} />
        <CountTile label="Waiting for approval" value={formatNumber(prepared.counts.waiting)} />
        <CountTile label="Engagement" value={prepared.engagementTracked ? "From the sheet" : "Not tracked yet"} />
      </div>

      {prepared.totalPosts === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">No content posts yet.</p>
      ) : prepared.shown.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">{prepared.emptyMessage}</p>
      ) : (
        <div className="space-y-4">
          {prepared.shown.map((post, index) => (
            <PostCard key={`${post.dateKey}-${post.platform}-${post.account}-${index}`} post={post} tracked={prepared.engagementTracked} />
          ))}
        </div>
      )}

      {prepared.undated.length > 0 ? (
        <section className="space-y-4">
          <h2 className="text-2xl font-semibold">Posts with no date</h2>
          {prepared.undated.map((post, index) => (
            <PostCard key={`undated-${post.platform}-${index}`} post={post} tracked={prepared.engagementTracked} />
          ))}
        </section>
      ) : null}

      <section className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
        <h2 className="text-2xl font-semibold">Activity</h2>
        {prepared.activity.length === 0 ? (
          <p className="mt-3 text-base leading-7 text-muted">{prepared.emptyMessage}</p>
        ) : (
          <ol className="mt-4 space-y-3">
            {prepared.activity.map((sentence, index) => (
              <li key={`${sentence}-${index}`} className="text-base leading-7">
                {sentence}
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function ViewButton({ href, active, label, detail }: { href: string; active: boolean; label: string; detail: string }) {
  return (
    <a
      href={href}
      aria-current={active ? "true" : undefined}
      className={`rounded-2xl border px-5 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
        active ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:border-ink/40"
      }`}
    >
      <span className="block text-lg font-semibold">{label}</span>
      <span className={`mt-1 block text-sm ${active ? "text-bg/80" : "text-muted"}`}>{detail}</span>
    </a>
  );
}

function NavButton({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="inline-flex min-h-11 items-center rounded-full border border-line bg-bg px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
    >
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

function PostCard({ post, tracked }: { post: ContentPost; tracked: boolean }) {
  return (
    <article className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold">{post.account || "Account not named"}</h2>
          <p className="mt-2 text-base text-muted">{post.postType}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold">
            <PlatformMark platform={post.platform} />
            {post.platformLabel}
          </span>
          <span className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${statusClass(post.status)}`}>
            {post.statusLabel}
          </span>
        </div>
      </div>
      <p className="mt-3 text-base text-muted">{engagementLine(post, tracked)}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        {post.postUrl ? (
          <a
            href={post.postUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-base font-semibold text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
          >
            View post
          </a>
        ) : (
          <span className="inline-flex min-h-11 items-center text-base text-muted">No live post link yet</span>
        )}
        {post.imageUrl ? (
          <a
            href={post.imageUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
          >
            View image
          </a>
        ) : (
          <span className="inline-flex min-h-11 items-center text-base text-muted">No image link</span>
        )}
      </div>
      <details className="group mt-4 border-t border-line pt-4">
        <summary className="cursor-pointer list-none rounded-full px-1 py-2 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark [&::-webkit-details-marker]:hidden">
          Read post
          <span className="ml-2 inline-block text-muted group-open:rotate-180" aria-hidden>
            ▾
          </span>
        </summary>
        <div className="mt-4 space-y-4">
          <TextBlock label="Post text or slides" text={post.body} empty="No post text yet." />
          <TextBlock label="Caption" text={post.caption} empty="No caption." />
          <TextBlock label="Hashtags" text={post.hashtags} empty="No hashtags." />
        </div>
      </details>
    </article>
  );
}

function TextBlock({ label, text, empty }: { label: string; text: string; empty: string }) {
  return (
    <div>
      <h3 className="text-base font-semibold">{label}</h3>
      <p className="mt-2 whitespace-pre-wrap text-base leading-7 text-muted">{text || empty}</p>
    </div>
  );
}

function statusClass(status: ContentStatus): string {
  if (status === "posted") return "bg-good-bg text-good";
  if (status === "approved") return "bg-accent-soft text-ink";
  if (status === "waiting") return "bg-warn-bg text-warn";
  return "bg-line text-ink";
}

function PlatformMark({ platform }: { platform: ContentPlatform }) {
  if (platform === "linkedin") return <span aria-hidden className="font-mono text-sm">in</span>;
  if (platform === "instagram") return <span aria-hidden className="font-mono text-sm">ig</span>;
  return null;
}
