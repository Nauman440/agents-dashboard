import { AGENTS } from "@/lib/data/agents";
import { AGENT_SHEETS, NO_DATA_NOTE, NO_DATE_COLUMN_NOTE } from "@/lib/data/sheet-config";
import type { CountRow, DateScope, SheetSnapshot, TrackedNumber, TrendPoint, YesNoCount } from "@/lib/data/sheet-aggregate";
import { ACTIVITY_SERIES, POST_SERIES, SENT_SERIES } from "@/lib/chart-series";
import { formatAverage, formatClock, formatDelta, formatNumber } from "@/lib/format";
import { AgentLink, PageHeader, Panel, SplitList } from "@/components/report-ui";
import { TrendChart } from "@/components/trend-chart";

function points(trend: TrendPoint[] | null, key: string) {
  return (trend ?? []).map((point) => ({ label: point.label, values: { [key]: point.value } }));
}

function DateFilter({ scope, rangeLabel }: { scope: DateScope; rangeLabel: string }) {
  if (!scope.dated) {
    return (
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div
          className="inline-flex rounded-full border border-line bg-surface p-1 opacity-60"
          role="group"
          aria-disabled="true"
          aria-label="Date range unavailable"
        >
          {["Today", "7 days", "30 days"].map((label) => (
            <span key={label} className="rounded-full px-3 py-1 text-sm text-muted">
              {label}
            </span>
          ))}
        </div>
        <p className="text-sm text-muted">{scope.note ?? NO_DATE_COLUMN_NOTE}</p>
      </div>
    );
  }
  return <p className="mb-4 text-sm text-muted">Filtered to {rangeLabel}.</p>;
}

function Figure({ item }: { item: TrackedNumber }) {
  if (!item.tracked) return <p className="mt-2 text-lg text-muted">Not tracked yet</p>;
  return <p className="mt-2 font-mono text-3xl tabular-nums">{formatNumber(item.value)}</p>;
}

function Stat({ label, value, hint }: { label: string; value: number | string; hint?: string }) {
  return (
    <article className="rounded-2xl border border-line bg-surface p-4">
      <h3 className="text-xs font-medium tracking-[0.14em] text-muted uppercase">{label}</h3>
      <p className="mt-2 font-mono text-3xl tabular-nums">{typeof value === "number" ? formatNumber(value) : value}</p>
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
    </article>
  );
}

function YesNoList({ title, counts }: { title: string; counts: YesNoCount }) {
  const items: CountRow[] = [
    { label: "Yes", value: counts.yes },
    { label: "No", value: counts.no },
  ];
  if (counts.blank > 0) items.push({ label: "Blank", value: counts.blank });
  if (counts.other > 0) items.push({ label: "Other", value: counts.other });
  return (
    <Panel title={title}>
      <SplitList items={items} empty="No rows." />
    </Panel>
  );
}

function LeadInventory({ snapshot }: { snapshot: SheetSnapshot }) {
  const leads = snapshot.leads;
  return (
    <div className="space-y-6">
      {leads.activity.dated ? (
        <p className="text-sm text-muted">
          These counts are the full sheet.
          {leads.activity.blank > 0 ? ` ${formatNumber(leads.activity.blank)} leads have no date added.` : ""}
        </p>
      ) : (
        <DateFilter scope={leads.activity} rangeLabel={snapshot.range.label} />
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Leads" value={leads.total} />
        <Stat label="Teardowns ready" value={leads.teardownsReady} hint="Teardown link filled, or status Teardown ready" />
        <Stat label="Email verified" value={leads.emailVerified.yes} />
        <Stat
          label="Visibility score"
          value={formatAverage(leads.visibility.average)}
          hint={leads.visibility.scored === 0 ? "No scores" : `${formatNumber(leads.visibility.scored)} scored`}
        />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Leads by niche">
          <SplitList items={leads.byNiche} empty="No lead rows." />
        </Panel>
        <Panel title="Leads by state">
          <SplitList items={leads.byState} empty="No lead rows." />
        </Panel>
        <Panel title="Status">
          <SplitList items={leads.byStatus} empty="No lead rows." />
        </Panel>
        <Panel title="Fit">
          <SplitList items={leads.fit} empty="No lead rows." />
        </Panel>
        <Panel title="Score bands">
          <SplitList items={leads.scoreBands} empty="No scores." />
          {leads.unscored > 0 ? (
            <p className="mt-3 text-sm text-muted">{formatNumber(leads.unscored)} unscored.</p>
          ) : null}
        </Panel>
        <Panel title="Average score">
          <ul className="space-y-3">
            {leads.averageScoreByNiche.map((item) => (
              <li key={item.niche} className="flex items-baseline justify-between gap-3 text-sm">
                <span>{item.niche}</span>
                <span className="font-mono tabular-nums">
                  {formatAverage(item.average)}
                  <span className="text-muted"> · {formatNumber(item.scored)} scored</span>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
        <YesNoList title="Runs ads" counts={leads.runsAds} />
        <Panel title="Best social channel">
          <SplitList items={leads.bestSocialChannel} empty="No channel values." />
        </Panel>
      </div>
      <Panel title="Visibility score by niche">
        <ul className="space-y-3">
          {leads.visibility.byNiche.map((item) => (
            <li key={item.niche} className="flex items-baseline justify-between gap-3 text-sm">
              <span>{item.niche}</span>
              <span className="font-mono tabular-nums">
                {formatAverage(item.average)}
                <span className="text-muted"> · {formatNumber(item.scored)} scored</span>
              </span>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}

function ActivityTrend({ snapshot }: { snapshot: SheetSnapshot }) {
  const activity = snapshot.leads.activity;
  if (!activity.dated || !activity.trend) {
    return (
      <Panel title="Date added">
        <DateFilter scope={activity} rangeLabel={snapshot.range.label} />
      </Panel>
    );
  }
  return (
    <Panel title="Date added" aside={snapshot.range.label}>
      <p className="mb-4 text-sm text-muted">
        {formatNumber(activity.inRange)} leads added in this range, using Pakistan time.
        {activity.blank > 0 ? ` ${formatNumber(activity.blank)} have no date added, so they are left out.` : ""}
      </p>
      <TrendChart
        points={points(activity.trend, "touches")}
        series={ACTIVITY_SERIES}
        caption={`Leads with a Date added in ${snapshot.range.label.toLowerCase()}.`}
      />
    </Panel>
  );
}

function EmailSection({ snapshot }: { snapshot: SheetSnapshot }) {
  const email = snapshot.email;
  return (
    <div className="space-y-6">
      <DateFilter scope={email.date} rangeLabel={snapshot.range.label} />
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Drafted" value={email.drafted} hint="Every Email_Queue row" />
        <Stat label="Approved" value={email.approved} />
        <Stat label="Not approved" value={email.notApproved} />
        <article className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-xs font-medium tracking-[0.14em] text-muted uppercase">Sent</h3>
          <Figure item={email.sent} />
        </article>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Fit">
          <SplitList items={email.fit} empty="No email rows." />
        </Panel>
        <YesNoList title="Email verified" counts={email.emailVerified} />
      </div>
    </div>
  );
}

function SocialSection({ snapshot }: { snapshot: SheetSnapshot }) {
  const social = snapshot.social;
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Rows" value={social.rows} hint="All Social_Queue rows" />
        <Stat label="Drafted" value={social.drafted} />
        <Stat label="Sent" value={social.sent} hint="Date sent filled, or status says sent" />
        <article className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-xs font-medium tracking-[0.14em] text-muted uppercase">Replies</h3>
          <Figure item={social.replies} />
          <p className="mt-2 text-xs text-muted">Meetings: {social.meetings.tracked ? formatNumber(social.meetings.value) : "Not tracked yet"}</p>
        </article>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Channel">
          <SplitList items={social.byChannel} empty="No social rows." />
        </Panel>
        <Panel title="Status">
          <SplitList items={social.byStatus} empty="No social rows." />
        </Panel>
      </div>
      <Panel title="Date sent" aside={social.date.dated ? snapshot.range.label : undefined}>
        {social.date.dated && social.date.trend ? (
          <>
            <p className="mb-4 text-sm text-muted">
              {formatNumber(social.date.inRange)} rows have a Date sent in this range.
              {social.date.blank > 0 ? ` ${formatNumber(social.date.blank)} have no Date sent.` : ""}
            </p>
            <TrendChart
              points={points(social.date.trend, "sent")}
              series={SENT_SERIES}
              caption={`Social rows with Date sent in ${snapshot.range.label.toLowerCase()}.`}
            />
          </>
        ) : (
          <DateFilter scope={social.date} rangeLabel={snapshot.range.label} />
        )}
      </Panel>
    </div>
  );
}

function ContentSection({ snapshot }: { snapshot: SheetSnapshot }) {
  const posts = snapshot.posts;
  return (
    <div className="space-y-6">
      {posts.date.dated ? (
        <p className="text-sm text-muted">
          {formatNumber(posts.inRange)} in {snapshot.range.label.toLowerCase()} · {formatNumber(posts.total)} in the sheet.
        </p>
      ) : (
        <DateFilter scope={posts.date} rangeLabel={snapshot.range.label} />
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Posts" value={posts.date.dated ? posts.inRange : posts.total} />
        <Stat label="Approved" value={posts.approved} />
        <Stat label="In the sheet" value={posts.total} />
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Panel title="Platform">
          <SplitList items={posts.byPlatform} empty="No posts." />
        </Panel>
        <Panel title="Account">
          <SplitList items={posts.byAccount} empty="No posts." />
        </Panel>
        <Panel title="Post type">
          <SplitList items={posts.byPostType} empty="No posts." />
        </Panel>
      </div>
      {posts.date.dated && posts.date.trend ? (
        <Panel title="Posts" aside={snapshot.range.label}>
          <TrendChart
            points={points(posts.date.trend, "posts")}
            series={POST_SERIES}
            caption={`Posts by date in ${snapshot.range.label.toLowerCase()}.`}
          />
        </Panel>
      ) : null}
    </div>
  );
}

function EmptyTabs({ snapshot }: { snapshot: SheetSnapshot }) {
  const tabs = [
    { label: "Clients", tab: snapshot.clients },
    { label: "Website track", tab: snapshot.websiteTrack },
    { label: "Pipeline sheet", tab: snapshot.pipelineSheet },
  ];
  return (
    <Panel title="Other tabs">
      <ul className="divide-y divide-line">
        {tabs.map((item) => (
          <li key={item.label} className="flex items-baseline justify-between gap-3 py-3 text-sm">
            <span>{item.label}</span>
            <span className="text-muted">{item.tab.empty ? NO_DATA_NOTE : `${formatNumber(item.tab.rows)} rows`}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function SheetOverview({ snapshot }: { snapshot: SheetSnapshot }) {
  const postsDelta =
    snapshot.totals.postsPrevious === null
      ? null
      : formatDelta(snapshot.totals.posts, snapshot.totals.postsPrevious);
  return (
    <div className="space-y-6">
      <PageHeader
        title="Overview"
        sourceLabel={snapshot.source.label}
        lede={`Counts from the live sheet. ${snapshot.range.spanLabel}. Sections without dates ignore the range. Through ${formatClock(new Date(snapshot.range.asOf))}.`}
      />
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Stat label="Leads" value={snapshot.totals.leads} />
        <Stat label="Teardowns ready" value={snapshot.totals.teardownsReady} />
        <Stat label="Outreach drafted" value={snapshot.totals.outreachDrafted} hint="Email rows plus unsent social rows" />
        <Stat label="Outreach sent" value={snapshot.totals.outreachSent.value} hint="Social queue only. Email sent is not tracked yet." />
        <article className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-xs font-medium tracking-[0.14em] text-muted uppercase">Replies</h3>
          <Figure item={snapshot.totals.replies} />
        </article>
        <article className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-xs font-medium tracking-[0.14em] text-muted uppercase">Meetings</h3>
          <Figure item={snapshot.totals.meetings} />
        </article>
        <article className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-xs font-medium tracking-[0.14em] text-muted uppercase">Posts</h3>
          <p className="mt-2 font-mono text-3xl tabular-nums">{formatNumber(snapshot.totals.posts)}</p>
          {postsDelta ? (
            <p className="mt-2 text-sm text-muted">
              <span className={postsDelta.tone === "up" ? "text-good" : postsDelta.tone === "down" ? "text-bad" : ""}>
                {postsDelta.text}
              </span>{" "}
              {snapshot.range.compareLabel}
            </p>
          ) : (
            <p className="mt-2 text-xs text-muted">{NO_DATE_COLUMN_NOTE}</p>
          )}
        </article>
      </div>
      <LeadInventory snapshot={snapshot} />
      <ActivityTrend snapshot={snapshot} />
      <Panel title="Email queue">
        <EmailSection snapshot={snapshot} />
      </Panel>
      <Panel title="Social queue">
        <SocialSection snapshot={snapshot} />
      </Panel>
      <Panel title="Content">
        <ContentSection snapshot={snapshot} />
      </Panel>
      <EmptyTabs snapshot={snapshot} />
    </div>
  );
}

function agentFigure(snapshot: SheetSnapshot, id: string): string {
  if (id === "prospector") return `${formatNumber(snapshot.leads.total)} leads`;
  if (id === "auditor") return `${formatNumber(snapshot.leads.teardownsReady)} teardowns`;
  if (id === "outreach") return `${formatNumber(snapshot.email.drafted)} drafted`;
  if (id === "linkedin-outreach") return `${formatNumber(snapshot.social.linkedin.sent)} sent`;
  if (id === "instagram-hvac") return `${formatNumber(snapshot.social.instagram.sent)} sent`;
  if (id === "content-creator") return `${formatNumber(snapshot.posts.total)} posts`;
  return "No data";
}

export function SheetAgents({ snapshot, agentId }: { snapshot: SheetSnapshot; agentId: string }) {
  const agent = AGENTS.find((item) => item.id === agentId) ?? AGENTS[0];
  const mapping = AGENT_SHEETS[agent.id];
  return (
    <div className="space-y-6">
      <PageHeader
        title="Agents"
        sourceLabel={snapshot.source.label}
        lede="Each agent reads the tab mapped to it. Rocket and Developer have no tab yet."
      />
      <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1 lg:mb-0 lg:flex-col lg:overflow-visible">
          {AGENTS.map((item) => (
            <AgentLink
              key={item.id}
              href={`/agents?range=${snapshot.range.key}&agent=${item.id}`}
              active={item.id === agent.id}
              name={item.name}
              role={item.role}
              figure={agentFigure(snapshot, item.id)}
            />
          ))}
        </div>
        <div className="space-y-6">
          <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <p className="text-xs font-medium tracking-[0.14em] text-muted uppercase">{agent.role}</p>
            <h2 className="mt-2 font-display text-4xl tracking-tight">{agent.name}</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">{agent.summary}</p>
            <p className="mt-3 text-sm">
              {mapping?.empty ? "No sheet tab is mapped to this agent." : `Counts from ${mapping?.label}.`}
            </p>
          </section>
          {mapping?.empty ? (
            <Panel title="Nothing to count">
              <p className="text-sm text-muted">This agent has no rows in the workbook yet.</p>
            </Panel>
          ) : null}
          {agent.id === "prospector" ? (
            <>
              <LeadInventory snapshot={snapshot} />
              <ActivityTrend snapshot={snapshot} />
            </>
          ) : null}
          {agent.id === "auditor" ? (
            <div className="space-y-6">
              {snapshot.leads.activity.dated ? null : <DateFilter scope={snapshot.leads.activity} rangeLabel={snapshot.range.label} />}
              <div className="grid gap-3 sm:grid-cols-2">
                <Stat label="Teardowns ready" value={snapshot.leads.teardownsReady} />
                <Stat label="Leads" value={snapshot.leads.total} />
              </div>
              <div className="grid gap-6 lg:grid-cols-2">
                <Panel title="Teardowns by niche">
                  <SplitList items={snapshot.leads.teardownsByNiche} empty="No teardowns." />
                </Panel>
                <Panel title="Lead status">
                  <SplitList items={snapshot.leads.byStatus} empty="No lead rows." />
                </Panel>
              </div>
            </div>
          ) : null}
          {agent.id === "outreach" ? <EmailSection snapshot={snapshot} /> : null}
          {agent.id === "linkedin-outreach" || agent.id === "instagram-hvac" ? (
            <ChannelAgent snapshot={snapshot} group={agent.id === "linkedin-outreach" ? "linkedin" : "instagram"} />
          ) : null}
          {agent.id === "content-creator" ? <ContentSection snapshot={snapshot} /> : null}
        </div>
      </div>
    </div>
  );
}

function ChannelAgent({ snapshot, group }: { snapshot: SheetSnapshot; group: "linkedin" | "instagram" }) {
  const slice = group === "linkedin" ? snapshot.social.linkedin : snapshot.social.instagram;
  const channels = snapshot.social.channels.filter((item) => item.group === group);
  const label = group === "linkedin" ? "LinkedIn" : "Instagram";
  return (
    <div className="space-y-6">
      <p className="text-sm text-muted">
        {label} rows in Social_Queue. {formatNumber(snapshot.social.otherRows)} rows are another channel and stay in the overview.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Rows" value={slice.rows} />
        <Stat label="Drafted" value={slice.drafted} />
        <Stat label="Sent" value={slice.sent} />
      </div>
      {channels.length === 0 ? <p className="text-sm text-muted">No {label} rows.</p> : null}
      {channels.map((channel) =>
        channel.trend ? (
          <Panel key={channel.label} title={channel.label} aside={snapshot.range.label}>
            <TrendChart
              points={points(channel.trend, "sent")}
              series={SENT_SERIES}
              caption={`${channel.label} rows with Date sent.`}
            />
          </Panel>
        ) : null,
      )}
      {!snapshot.social.date.dated ? <DateFilter scope={snapshot.social.date} rangeLabel={snapshot.range.label} /> : null}
    </div>
  );
}

export function SheetPipeline({ snapshot }: { snapshot: SheetSnapshot }) {
  const stages: { label: string; value: string; detail: string }[] = [
    { label: "Leads", value: formatNumber(snapshot.leads.total), detail: "Rows on HVAC_Leads and Dental_Leads." },
    {
      label: "Teardowns ready",
      value: formatNumber(snapshot.leads.teardownsReady),
      detail: "A teardown link is filled, or the status is Teardown ready.",
    },
    {
      label: "Outreach drafted",
      value: formatNumber(snapshot.totals.outreachDrafted),
      detail: "Email queue rows, plus social rows that are not sent.",
    },
    {
      label: "Outreach sent",
      value: formatNumber(snapshot.social.sent),
      detail: "Social queue only. Email sent is not tracked yet.",
    },
    { label: "Replies", value: "Not tracked yet", detail: "Neither queue has a reply column." },
    { label: "Meetings", value: "Not tracked yet", detail: "Neither queue has a meeting column." },
  ];
  return (
    <div className="space-y-6">
      <PageHeader
        title="Pipeline"
        sourceLabel={snapshot.source.label}
        lede="From the lead tabs through outreach. The Pipeline sheet itself has no rows yet."
      />
      <Panel title="Funnel">
        <ol className="space-y-5">
          {stages.map((stage) => (
            <li key={stage.label}>
              <div className="flex items-baseline justify-between gap-3">
                <h3 className="font-medium">{stage.label}</h3>
                <p className="font-mono text-2xl tabular-nums">{stage.value}</p>
              </div>
              <p className="mt-1 text-sm text-muted">{stage.detail}</p>
            </li>
          ))}
        </ol>
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Leads by niche">
          <SplitList items={snapshot.leads.byNiche} empty="No lead rows." />
        </Panel>
        <Panel title="Fit">
          <SplitList items={snapshot.leads.fit} empty="No lead rows." />
        </Panel>
      </div>
      <EmptyTabs snapshot={snapshot} />
    </div>
  );
}
