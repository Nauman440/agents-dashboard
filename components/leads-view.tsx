import { unstable_rethrow } from "next/navigation";
import { connection } from "next/server";
import type { ReactNode } from "react";
import { CopyButton } from "@/components/copy-button";
import { DataError } from "@/components/report-ui";
import { assertRequestAuth } from "@/lib/auth-request";
import { isSheetsSource } from "@/lib/data";
import {
  FIT_HELP,
  addedPhrase,
  bestNetwork,
  displayDomain,
  emailHref,
  emptyAddedMessage,
  formatLocation,
  lastPostPhrase,
  leadHref,
  parseLeadQuery,
  phoneHref,
  prepareLeads,
  scorePresentation,
  statusPresentation,
  type LeadDetail,
  type PreparedLeads,
  type SocialNetwork,
  type ScoreTone,
  type StatusTone,
} from "@/lib/data/lead-list";
import { safeSheetError } from "@/lib/data/sheet-errors";
import { loadLeadDirectory } from "@/lib/data/sheets";
import { sentPhrase, socialHref, type SocialItem } from "@/lib/data/social-queue";
import { formatNumber } from "@/lib/format";

const SCORE_CLASS: Record<ScoreTone, string> = {
  strong: "bg-good-bg text-good",
  good: "bg-accent-soft text-ink",
  okay: "bg-warn-bg text-warn",
  weak: "bg-bad-bg text-bad",
  none: "bg-line text-muted",
};

const STATUS_CLASS: Record<StatusTone, string> = {
  good: "bg-good-bg text-good",
  warn: "bg-warn-bg text-warn",
  bad: "bg-bad-bg text-bad",
  neutral: "bg-line text-ink",
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export async function LeadsScreen({
  searchParams,
}: {
  searchParams: Promise<{
    niche?: string | string[];
    sort?: string | string[];
    q?: string | string[];
    status?: string | string[];
    state?: string | string[];
    added?: string | string[];
  }>;
}) {
  await connection();
  await assertRequestAuth();
  const params = await searchParams;
  const query = parseLeadQuery({
    niche: first(params.niche),
    sort: first(params.sort),
    q: first(params.q),
    status: first(params.status),
    state: first(params.state),
    added: first(params.added),
  });
  if (!isSheetsSource(process.env.METRICS_SOURCE)) {
    return <SheetRequired />;
  }
  let prepared: PreparedLeads<LeadDetail & { outreach: SocialItem[] }> | null = null;
  let message = "";
  try {
    const leads = await loadLeadDirectory(process.env);
    prepared = prepareLeads(leads, query);
  } catch (error) {
    unstable_rethrow(error);
    message = safeSheetError(error);
  }
  if (!prepared) return <DataError message={message} live />;
  return <LeadBoard prepared={prepared} />;
}

function SheetRequired() {
  return (
    <section className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
      <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Leads</h1>
      <p className="mt-4 max-w-2xl text-base leading-7 text-muted">
        This page lists each business from the live Google Sheet. It stays empty while the dashboard is showing sample numbers.
      </p>
    </section>
  );
}

function LeadBoard({
  prepared,
}: {
  prepared: PreparedLeads<LeadDetail & { outreach: SocialItem[] }>;
}) {
  const { query } = prepared;
  const noun = query.niche === "hvac" ? "HVAC leads" : query.niche === "dental" ? "dental leads" : "leads";
  const filtersActive = Boolean(query.q || query.status || query.state);
  const asOf = new Date(prepared.asOf);
  return (
    <div className="space-y-6">
      <header className="max-w-3xl">
        <h1 className="font-display text-4xl tracking-tight sm:text-5xl">Leads</h1>
        <p className="mt-3 text-base leading-7 text-muted sm:text-lg">
          These are the heating and cooling companies and dental offices the prospector found. Pick a type, then open a business for the website report, the offer, and the latest update.
        </p>
      </header>

      <div className="grid gap-3 sm:grid-cols-3" role="navigation" aria-label="Business type">
        <NicheButton href={leadHref(query, { niche: "all" })} active={query.niche === "all"} label="All leads" count={prepared.totalAll} />
        <NicheButton href={leadHref(query, { niche: "hvac" })} active={query.niche === "hvac"} label="HVAC" detail="Heating and cooling" count={prepared.totalHvac} />
        <NicheButton href={leadHref(query, { niche: "dental" })} active={query.niche === "dental"} label="Dental" detail="Dental offices" count={prepared.totalDental} />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" role="navigation" aria-label="When the lead was added">
        {(
          [
            ["all", "All time"],
            ["today", "Today"],
            ["yesterday", "Yesterday"],
            ["7d", "Last 7 days"],
            ["30d", "Last 30 days"],
          ] as const
        ).map(([key, label]) => (
          <NicheButton
            key={key}
            href={leadHref(query, { added: key })}
            active={query.added === key}
            label={label}
            count={prepared.addedCounts[key]}
          />
        ))}
      </div>

      <form action="/leads" method="get" className="flex flex-col gap-3 rounded-2xl border border-line bg-surface p-4 sm:flex-row sm:items-end">
        {query.niche !== "all" ? <input type="hidden" name="niche" value={query.niche} /> : null}
        {query.sort !== "score" ? <input type="hidden" name="sort" value={query.sort} /> : null}
        {query.added !== "all" ? <input type="hidden" name="added" value={query.added} /> : null}
        {query.status ? <input type="hidden" name="status" value={query.status} /> : null}
        {query.state ? <input type="hidden" name="state" value={query.state} /> : null}
        <label className="block flex-1 text-base font-medium">
          Search by business or city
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

      <div className="flex flex-wrap items-center gap-2" role="navigation" aria-label="Sort">
        <span className="text-base text-muted">Sort</span>
        <SortLink href={leadHref(query, { sort: "score" })} active={query.sort === "score"} label="Highest score" />
        <SortLink href={leadHref(query, { sort: "name" })} active={query.sort === "name"} label="Name A to Z" />
      </div>

      {prepared.statuses.length > 0 ? (
        <ChipRow label="Status">
          <Chip href={leadHref(query, { status: "" })} active={!query.status} label="Any status" />
          {prepared.statuses.map((status) => (
            <Chip
              key={status.slug}
              href={leadHref(query, { status: query.status === status.slug ? "" : status.slug })}
              active={query.status === status.slug}
              label={`${status.label} (${formatNumber(status.count)})`}
            />
          ))}
        </ChipRow>
      ) : null}

      {prepared.states.length > 0 ? (
        <ChipRow label="State">
          <Chip href={leadHref(query, { state: "" })} active={!query.state} label="Any state" />
          {prepared.states.map((state) => (
            <Chip
              key={state.code}
              href={leadHref(query, { state: query.state === state.code ? "" : state.code })}
              active={query.state === state.code}
              label={`${state.code} (${formatNumber(state.count)})`}
            />
          ))}
        </ChipRow>
      ) : null}

      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="text-base text-ink">
          Showing {formatNumber(prepared.shown.length)} of {formatNumber(prepared.windowTotal)} {noun}
        </p>
        {filtersActive ? (
          <a href={leadHref(query, { q: "", status: "", state: "" })} className="text-base font-medium underline">
            Clear search and filters
          </a>
        ) : null}
      </div>

      <ScoreLegend />

      {prepared.nicheTotal === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">
          {prepared.totalAll === 0 ? "No leads yet." : `No ${noun} yet.`}
        </p>
      ) : prepared.windowTotal === 0 && query.added !== "all" ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">
          {emptyAddedMessage(query.added, asOf)}{" "}
          <a href={leadHref(query, { added: "all" })} className="font-semibold underline">
            All time
          </a>
        </p>
      ) : prepared.shown.length === 0 ? (
        <p className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">No leads match your search.</p>
      ) : (
        <div className="space-y-4">
          {prepared.shown.map((lead, index) => (
            <LeadCard key={`${lead.niche}-${lead.business}-${lead.city}-${index}`} lead={lead} asOf={asOf} />
          ))}
        </div>
      )}
    </div>
  );
}

function NicheButton({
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

function SortLink({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <a
      href={href}
      aria-current={active ? "true" : undefined}
      className={`rounded-full px-4 py-2 text-base font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
        active ? "bg-ink text-bg" : "border border-line bg-surface text-ink"
      }`}
    >
      {label}
    </a>
  );
}

function ChipRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-2" role="navigation" aria-label={label}>
      <span className="text-base text-muted">{label}</span>
      {children}
    </div>
  );
}

function Chip({ href, active, label }: { href: string; active: boolean; label: string }) {
  return (
    <a
      href={href}
      aria-current={active ? "true" : undefined}
      className={`rounded-full px-3 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
        active ? "bg-ink text-bg" : "border border-line bg-surface text-ink"
      }`}
    >
      {label}
    </a>
  );
}

function ScoreLegend() {
  const items: { tone: ScoreTone; label: string }[] = [
    { tone: "strong", label: "Strong — 9 or 10" },
    { tone: "good", label: "Good — 7 or 8" },
    { tone: "okay", label: "Okay — 5 or 6" },
    { tone: "weak", label: "Weak — 4 or below" },
  ];
  return (
    <ul className="flex flex-wrap gap-3 text-sm" aria-label="Score colors">
      {items.map((item) => (
        <li key={item.tone} className={`rounded-full px-3 py-1 font-medium ${SCORE_CLASS[item.tone]}`}>
          {item.label}
        </li>
      ))}
    </ul>
  );
}

function LeadCard({ lead, asOf }: { lead: LeadDetail & { outreach: SocialItem[] }; asOf: Date }) {
  const score = scorePresentation(lead.score);
  const status = statusPresentation(lead.status);
  const name = lead.business || "Unnamed business";
  const mail = emailHref(lead.email);
  const phone = phoneHref(lead.phone);
  return (
    <article className="rounded-2xl border border-line bg-surface p-5 sm:p-6">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="min-w-0">
          {lead.website ? (
            <a
              href={lead.website}
              target="_blank"
              rel="noopener noreferrer"
              className="text-2xl font-semibold underline decoration-ink underline-offset-4"
            >
              {name}
              <span className="sr-only"> (opens the website in a new tab)</span>
            </a>
          ) : (
            <p className="text-2xl font-semibold">{name}</p>
          )}
          <p className="mt-2 text-base text-muted">
            <span className="font-semibold text-ink">{lead.niche}</span>
            <span aria-hidden> · </span>
            {formatLocation(lead.city, lead.state)}
          </p>
          <p className={lead.addedAt ? "mt-2 text-base text-muted" : "mt-2 text-sm text-muted"}>
            {addedPhrase(lead.addedAt, asOf)}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <p className={`inline-flex items-baseline gap-2 rounded-full px-3 py-1 ${SCORE_CLASS[score.tone]}`}>
            <span className="font-mono text-lg tabular-nums">{score.text}</span>
            {score.word ? <span className="text-sm font-semibold">{score.word}</span> : null}
          </p>
          <span className={`inline-flex rounded-full px-3 py-1 text-sm font-semibold ${STATUS_CLASS[status.tone]}`}>
            {status.label}
          </span>
          {lead.outreach.map((item) => (
            <span key={`${item.channel}-${item.stage}`} className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold">
              Social: {item.stageLabel}
            </span>
          ))}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {lead.website ? <WebsiteLink url={lead.website} /> : <span className="text-base text-muted">No website</span>}
        {mail ? <ContactLink href={mail} label="Email" /> : <span className="text-base text-muted">No email</span>}
        {phone ? <ContactLink href={phone} label="Call" /> : <span className="text-base text-muted">No phone</span>}
      </div>
      <details className="group mt-4 border-t border-line pt-4">
        <summary className="cursor-pointer list-none rounded-full px-1 py-2 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark [&::-webkit-details-marker]:hidden">
          More details
          <span className="ml-2 inline-block text-muted group-open:rotate-180" aria-hidden>
            ▾
          </span>
        </summary>
        <dl className="mt-4 grid gap-5 text-base sm:grid-cols-2">
          <Detail term="Website">
            {lead.website ? <WebsiteLink url={lead.website} /> : <span>No website</span>}
          </Detail>
          <Detail term="Offer">
            <span className="font-semibold">{lead.fit === "Unknown" ? "Not set yet" : lead.fit}</span>
            <span className="mt-1 block text-muted">{FIT_HELP[lead.fit]}</span>
          </Detail>
          <Detail term="Website report">
            {lead.teardownUrl ? (
              <a href={lead.teardownUrl} target="_blank" rel="noopener noreferrer" className="font-semibold underline">
                Open the report
              </a>
            ) : (
              <span>No report yet</span>
            )}
          </Detail>
          <Detail term="Best place online">{lead.socialChannel || "Not listed"}</Detail>
          <div className="sm:col-span-2">
            <SocialOutreach lead={lead} asOf={asOf} />
          </div>
          <div className="sm:col-span-2">
            <SocialProfiles lead={lead} asOf={asOf} />
          </div>
          <Detail term="Last update">{lead.lastTouch || "No date yet"}</Detail>
          <Detail term="Next step">{lead.nextStep || "No next step yet"}</Detail>
          <Detail term="Email check">{lead.emailVerified ? "Email checked" : "Email not checked yet"}</Detail>
          <Detail term="Email address">{mail ? <a href={mail} className="underline">{lead.email}</a> : "No email on file"}</Detail>
          <Detail term="Phone">{phone ? <a href={phone} className="underline">{lead.phone}</a> : "No phone on file"}</Detail>
        </dl>
      </details>
    </article>
  );
}

function SocialOutreach({ lead, asOf }: { lead: LeadDetail & { outreach: SocialItem[] }; asOf: Date }) {
  return (
    <div>
      <p className="text-sm text-muted">Social outreach</p>
      {lead.outreach.length === 0 ? (
        <p className="mt-2 text-base">No social message planned yet</p>
      ) : (
        <div className="mt-3 space-y-4">
          {lead.outreach.map((item, index) => (
            <OutreachRow key={`${item.channel}-${item.stage}-${index}`} item={item} asOf={asOf} business={lead.business} />
          ))}
        </div>
      )}
    </div>
  );
}

function OutreachRow({ item, asOf, business }: { item: SocialItem; asOf: Date; business: string }) {
  const sent = sentPhrase(item.sentAt, asOf);
  return (
    <div className="rounded-2xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex rounded-full bg-accent-soft px-3 py-1 text-sm font-semibold">{item.channelLabel}</span>
        <span className="inline-flex rounded-full bg-line px-3 py-1 text-sm font-semibold">{item.stageLabel}</span>
      </div>
      {sent ? <p className="mt-3 text-base text-muted">{sent}</p> : null}
      <p className="mt-2 text-base font-semibold">Next step: {item.nextStep}</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {item.profileUrl ? (
          <a
            href={item.profileUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-full bg-ink px-4 text-base font-semibold text-bg"
          >
            Open profile
          </a>
        ) : (
          <span className="text-base text-muted">No profile link</span>
        )}
        {business ? (
          <a href={socialHref({ stage: "all", channel: "all", niche: "all", q: business })} className="text-base font-semibold underline">
            Open in Social Queue
          </a>
        ) : null}
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer list-none py-2 text-base font-semibold [&::-webkit-details-marker]:hidden">
          See messages
        </summary>
        <div className="mt-3 space-y-4">
          {item.channel === "linkedin" ? (
            <OutreachMessage label="Connection request note" text={item.connectionNote} empty="No connection note yet." />
          ) : null}
          <OutreachMessage label="First message" text={item.message1} empty="No first message yet." />
          <OutreachMessage label="Follow-up message" text={item.message2} empty="No follow-up message yet." />
        </div>
      </details>
    </div>
  );
}

function OutreachMessage({ label, text, empty }: { label: string; text: string; empty: string }) {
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

function SocialProfiles({ lead, asOf }: { lead: LeadDetail; asOf: Date }) {
  const best = bestNetwork(lead.socialChannel);
  const profiles: { network: SocialNetwork; url: string | null; lastPost: string | null }[] = [
    { network: "linkedin", url: lead.linkedinUrl, lastPost: null },
    { network: "facebook", url: lead.facebookUrl, lastPost: lastPostPhrase(lead.facebookLastPost, asOf) },
    { network: "instagram", url: lead.instagramUrl, lastPost: lastPostPhrase(lead.instagramLastPost, asOf) },
  ];
  return (
    <div>
      <p className="text-sm text-muted">Social profiles</p>
      <ul className="mt-2 flex flex-wrap gap-4">
        {profiles.map((profile) => (
          <li key={profile.network} className="flex max-w-full flex-col gap-1">
            {profile.url ? (
              <a
                href={profile.url}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark ${
                  best === profile.network ? "bg-accent-soft text-ink ring-2 ring-mark" : "bg-ink text-bg"
                }`}
              >
                <SocialIcon network={profile.network} />
                {profile.network === "linkedin" ? "LinkedIn" : profile.network === "facebook" ? "Facebook" : "Instagram"}
              </a>
            ) : (
              <span className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line px-4 text-base text-muted">
                <SocialIcon network={profile.network} />
                Not found
              </span>
            )}
            {best === profile.network ? <span className="text-sm font-semibold">Best way to reach</span> : null}
            {profile.lastPost ? <span className="text-sm text-muted">{profile.lastPost}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

function SocialIcon({ network }: { network: SocialNetwork }) {
  if (network === "linkedin") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden fill="currentColor">
        <path d="M4.7 3.4A2.2 2.2 0 1 0 4.7 7.8 2.2 2.2 0 0 0 4.7 3.4zM3 9h3.4v12H3zM10 9h3.3v1.6h.1c.5-.9 1.6-1.8 3.3-1.8 3.5 0 4.2 2.3 4.2 5.3V21H17.5v-5.3c0-1.3 0-2.9-1.8-2.9s-2.1 1.4-2.1 2.8V21H10z" />
      </svg>
    );
  }
  if (network === "facebook") {
    return (
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden fill="currentColor">
        <path d="M14.5 8.5V6.8c0-.7.5-1 1.2-1H17V3h-2.2C12.2 3 11 4.4 11 6.6v1.9H9V11h2v10h3.5V11h2.3l.4-2.5h-2.7z" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8">
      <rect x="4" y="4" width="16" height="16" rx="5" />
      <circle cx="12" cy="12" r="3.5" />
      <circle cx="17.2" cy="6.8" r="0.8" fill="currentColor" stroke="none" />
    </svg>
  );
}

function WebsiteLink({ url }: { url: string }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-4 text-base font-semibold text-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3c2.5 2.8 3.8 5.8 3.8 9s-1.3 6.2-3.8 9c-2.5-2.8-3.8-5.8-3.8-9s1.3-6.2 3.8-9z" />
      </svg>
      Visit website
      <span className="font-normal text-bg/80">{displayDomain(url)}</span>
    </a>
  );
}

function ContactLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      className="inline-flex min-h-11 items-center rounded-full border border-line px-4 text-base font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
    >
      {label}
    </a>
  );
}

function Detail({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div>
      <dt className="text-sm text-muted">{term}</dt>
      <dd className="mt-1">{children}</dd>
    </div>
  );
}
