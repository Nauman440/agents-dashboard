import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import { CopyButton } from "@/components/copy-button";
import { DataError } from "@/components/report-ui";
import { assertRequestAuth } from "@/lib/auth-request";
import { isSheetsSource } from "@/lib/data";
import { safeSheetError } from "@/lib/data/sheet-errors";
import { loadSocialQueue } from "@/lib/data/sheets";
import {
  parseSocialQuery,
  prepareSocialQueue,
  sentPhrase,
  socialHref,
  type PreparedQueue,
  type QueueChannel,
  type SocialItem,
  type SocialStage,
} from "@/lib/data/social-queue";
import { formatNumber } from "@/lib/format";

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function SocialQueueScreen({
  searchParams,
}: {
  searchParams: Promise<{
    stage?: string | string[];
    channel?: string | string[];
    niche?: string | string[];
    q?: string | string[];
  }>;
}) {
  await connection();
  await assertRequestAuth();
  const params = await searchParams;
  const query = parseSocialQuery({
    stage: first(params.stage),
    channel: first(params.channel),
    niche: first(params.niche),
    q: first(params.q),
  });
  if (!isSheetsSource(process.env.METRICS_SOURCE)) {
    return <SheetRequired />;
  }
  let prepared: PreparedQueue | null = null;
  let message = "";
  try {
    const items = await loadSocialQueue(process.env);
    prepared = prepareSocialQueue(items, query);
  } catch (error) {
    unstable_rethrow(error);
    message = safeSheetError(error);
  }
  if (!prepared) return <DataError message={message} live />;
  return <QueueBoard prepared={prepared} />;
}

function SheetRequired() {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Social Queue</h1>
      <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
        This page shows the Facebook and LinkedIn messages from the live Google Sheet. It stays empty while the dashboard is showing sample numbers.
      </p>
    </section>
  );
}

function QueueBoard({ prepared }: { prepared: PreparedQueue }) {
  const { query } = prepared;
  const asOf = new Date(prepared.asOf);
  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Social Queue</h1>
        <p className="mt-3 text-base leading-7 text-muted sm:text-lg">
          These are the Facebook and LinkedIn messages waiting to go out. Open a card to read the words and copy them.
        </p>
        <p className="mt-3 text-lg font-semibold">{prepared.summary}</p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3" role="navigation" aria-label="Business type">
        {prepared.nicheCounts.map((niche) => (
          <FilterButton
            key={niche.niche}
            href={socialHref(query, { niche: niche.niche })}
            active={query.niche === niche.niche}
            label={niche.label}
            detail={niche.detail}
            count={niche.count}
          />
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="navigation" aria-label="Message stage">
        <FilterButton
          href={socialHref(query, { stage: "all" })}
          active={query.stage === "all"}
          label="All messages"
          count={prepared.stageCounts.reduce((sum, stage) => sum + stage.count, 0)}
        />
        {prepared.stageCounts.map((stage) => (
          <FilterButton
            key={stage.stage}
            href={socialHref(query, { stage: stage.stage })}
            active={query.stage === stage.stage}
            label={stage.label}
            count={stage.count}
          />
        ))}
      </div>

      <div className="grid gap-3 sm:grid-cols-3" role="navigation" aria-label="Channel">
        {prepared.channelCounts.map((channel) => (
          <FilterButton
            key={channel.channel}
            href={socialHref(query, { channel: channel.channel })}
            active={query.channel === channel.channel}
            label={channel.label}
            count={channel.count}
          />
        ))}
      </div>

      <form action="/social" method="get" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-end">
        {query.niche !== "all" ? <input type="hidden" name="niche" value={query.niche} /> : null}
        {query.stage !== "all" ? <input type="hidden" name="stage" value={query.stage} /> : null}
        {query.channel !== "all" ? <input type="hidden" name="channel" value={query.channel} /> : null}
        <label className="block flex-1 text-base font-medium">
          Search by business name
          <input
            name="q"
            defaultValue={query.q}
            className="mt-2 w-full rounded-xl border border-line bg-bg px-4 py-3 text-base text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
          />
        </label>
        <button
          type="submit"
          className="rounded-full bg-ink px-5 py-3 text-base font-medium text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
        >
          Search
        </button>
      </form>

      <p className="text-base">
        Showing {formatNumber(prepared.shown.length)} of {formatNumber(prepared.nicheTotal)} messages
      </p>

      {prepared.total === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">No social messages yet.</p>
      ) : prepared.shown.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">
          {query.q
            ? "No messages match your search."
            : query.niche === "hvac"
              ? "No HVAC messages in this group yet."
              : query.niche === "dental"
                ? "No dental messages in this group yet."
                : "Nothing in this group yet."}
        </p>
      ) : (
        <div className="space-y-4">
          {prepared.shown.map((item, index) => (
            <QueueCard key={`${item.business}-${item.channel}-${index}`} item={item} asOf={asOf} />
          ))}
        </div>
      )}
    </div>
  );
}

function FilterButton({
  href,
  active,
  label,
  detail,
  count,
}: {
  href: string;
  active: boolean;
  label: string;
  detail?: string;
  count: number;
}) {
  return (
    <a
      href={href}
      aria-current={active ? "true" : undefined}
      className={`rounded-2xl border px-5 py-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
        active ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:border-ink/40"
      }`}
    >
      <span className="block text-lg font-semibold">{label}</span>
      {detail ? <span className={`mt-1 block text-sm ${active ? "text-bg/80" : "text-muted"}`}>{detail}</span> : null}
      <span className="mt-2 block font-mono text-3xl tabular-nums">{formatNumber(count)}</span>
    </a>
  );
}

function QueueCard({ item, asOf }: { item: SocialItem; asOf: Date }) {
  const sent = sentPhrase(item.sentAt, asOf);
  const leadQuery = new URLSearchParams();
  if (item.leadNiche === "HVAC") leadQuery.set("niche", "hvac");
  if (item.leadNiche === "Dental") leadQuery.set("niche", "dental");
  if (item.leadName) leadQuery.set("q", item.leadName);
  return (
    <article className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold">{item.business || "Unnamed business"}</h2>
          <p className="mt-2 text-base text-muted">{item.owner || "Owner not known"}</p>
          {item.leadNiche ? (
            <a href={`/leads?${leadQuery.toString()}`} className="mt-2 inline-flex text-base font-semibold underline">
              {item.leadNiche === "HVAC" ? "HVAC" : "Dental"} lead
            </a>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold">
            <ChannelMark channel={item.channel} />
            {item.channelLabel}
          </span>
          <span className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${stageClass(item.stage)}`}>
            {item.stageLabel}
          </span>
        </div>
      </div>
      {sent ? <p className="mt-3 text-base text-muted">{sent}</p> : null}
      <p className="mt-3 text-base font-semibold">Next step: {item.nextStep}</p>
      <div className="mt-4">
        {item.profileUrl ? (
          <a
            href={item.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-base font-semibold text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
          >
            Open profile
          </a>
        ) : (
          <span className="text-base text-muted">No profile link</span>
        )}
      </div>
      <details className="group mt-4 border-t border-line pt-4">
        <summary className="cursor-pointer list-none rounded-full px-1 py-2 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark [&::-webkit-details-marker]:hidden">
          See messages
          <span className="ml-2 inline-block text-muted group-open:rotate-180" aria-hidden>
            ▾
          </span>
        </summary>
        <div className="mt-4 space-y-5">
          {item.channel === "linkedin" ? (
            <MessageBlock label="Connection request note" text={item.connectionNote} empty="No connection note yet." />
          ) : null}
          <MessageBlock label="First message" text={item.message1} empty="No first message yet." />
          <MessageBlock label="Follow-up message" text={item.message2} empty="No follow-up message yet." />
        </div>
      </details>
    </article>
  );
}

function MessageBlock({ label, text, empty }: { label: string; text: string; empty: string }) {
  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{label}</h3>
        {text ? <CopyButton text={text} /> : null}
      </div>
      <p className="mt-2 whitespace-pre-wrap text-base leading-7 text-muted">{text || empty}</p>
    </div>
  );
}

function stageClass(stage: SocialStage): string {
  if (stage === "ready") return "bg-warn-bg text-warn";
  if (stage === "sent") return "bg-accent-soft text-ink";
  if (stage === "replied") return "bg-good-bg text-good";
  if (stage === "not-interested") return "bg-bad-bg text-bad";
  if (stage === "done") return "bg-good-bg text-good";
  return "bg-line text-ink";
}

function ChannelMark({ channel }: { channel: QueueChannel }) {
  if (channel === "linkedin") return <span aria-hidden className="font-mono text-sm">in</span>;
  if (channel === "facebook") return <span aria-hidden className="font-mono text-sm">f</span>;
  return null;
}
