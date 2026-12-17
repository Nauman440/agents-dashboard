import { formatClock, formatNumber, formatPercent, formatWhen } from "@/lib/format";
import { loadReport, selectedAgent } from "@/lib/load-report";
import type { Report } from "@/lib/data/report";
import {
  ActivityList,
  AgentLink,
  Bars,
  DataError,
  KpiGrid,
  PageHeader,
  Panel,
  SampleNote,
  SplitList,
  StatusBadge,
} from "@/components/report-ui";
import { SheetAgents, SheetOverview, SheetPipeline } from "@/components/sheet-views";
import { TrendChart, type ChartPoint } from "@/components/trend-chart";
import { FUNNEL_SERIES, TREND_SERIES } from "@/lib/chart-series";

function lede(report: Report, sentence: string): string {
  return `${sentence} ${report.range.spanLabel}. ${report.range.label}, ${report.range.compareLabel}. Through ${formatClock(new Date(report.range.asOf))}.`;
}

function chartPoints(report: Report): ChartPoint[] {
  return report.trend.map((point) => ({
    label: point.label,
    values: {
      leadsFound: point.leadsFound,
      leadsScored: point.leadsScored,
      teardowns: point.teardowns,
      outreachSent: point.outreachSent,
      replies: point.replies,
      meetings: point.meetings,
      postsDrafted: point.postsDrafted,
      postsPublished: point.postsPublished,
    },
  }));
}

function chartCaption(report: Report): string {
  return report.range.bucketUnit === "hour" ? "Each point is an hour today, Central time." : "Each point is a day in this range.";
}

export async function OverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[]; agent?: string | string[] }>;
}) {
  const loaded = await loadReport(searchParams);
  if (!loaded.ok) return <DataError message={loaded.message} live={loaded.mode === "sheets"} />;
  if (loaded.mode === "sheets") return <SheetOverview snapshot={loaded.snapshot} />;
  const report = loaded.report;
  return (
    <div className="space-y-6">
      <SampleNote report={report} />
      <PageHeader
        title="Overview"
        sourceLabel={report.source.label}
        lede={lede(report, "What the agent team produced.")}
      />
      <KpiGrid report={report} />
      <Panel title="Trend" aside={report.range.label}>
        <TrendChart points={chartPoints(report)} series={TREND_SERIES} caption={chartCaption(report)} />
      </Panel>
      <Panel title="Recent runs" aside="Newest first">
        <ActivityList items={report.recent} />
      </Panel>
    </div>
  );
}

export async function AgentsPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[]; agent?: string | string[] }>;
}) {
  const loaded = await loadReport(searchParams);
  if (!loaded.ok) return <DataError message={loaded.message} live={loaded.mode === "sheets"} />;
  const params = await searchParams;
  if (loaded.mode === "sheets") {
    return <SheetAgents snapshot={loaded.snapshot} agentId={selectedAgent(params.agent, "prospector")} />;
  }
  const report = loaded.report;
  const requested = selectedAgent(params.agent, report.agents[0]?.id ?? "prospector");
  const agent = report.agents.find((item) => item.id === requested) ?? report.agents[0];
  if (!agent) return <DataError message="No agents are configured." />;
  const primary = agent.metrics[0];
  return (
    <div className="space-y-6">
      <SampleNote report={report} />
      <PageHeader
        title="Agents"
        sourceLabel={report.source.label}
        lede={lede(report, "Each agent's runs, output, and last result.")}
      />
      <div className="lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-6">
        <div className="mb-4 flex gap-2 overflow-x-auto pb-1 lg:mb-0 lg:flex-col lg:overflow-visible">
          {report.agents.map((item) => (
            <AgentLink
              key={item.id}
              href={`/agents?range=${report.range.key}&agent=${item.id}`}
              active={item.id === agent.id}
              name={item.name}
              role={item.role}
              figure={`${formatNumber(item.metrics[0]?.value ?? 0)} ${item.primaryLabel.toLowerCase()}`}
            />
          ))}
        </div>
        <div className="space-y-6">
          <section className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
            <p className="text-xs font-medium tracking-[0.14em] text-muted uppercase">{agent.role}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <h2 className="font-display text-4xl tracking-tight">{agent.name}</h2>
              {agent.lastRun ? <StatusBadge status={agent.lastRun.status} /> : null}
            </div>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">{agent.summary}</p>
            <ul className="mt-4 flex flex-wrap gap-2">
              {agent.checks.map((check) => (
                <li key={check} className="rounded-full border border-line px-2.5 py-1 text-xs text-muted">
                  {check}
                </li>
              ))}
            </ul>
            <p className="mt-4 text-sm">
              {agent.lastRun ? (
                <>
                  Last run {formatWhen(agent.lastRun.startedAt)}
                  <span className="text-muted"> · {agent.lastRun.title}</span>
                </>
              ) : agent.lastRunEver ? (
                <span className="text-muted">
                  No runs in this range. Last run {formatWhen(agent.lastRunEver.startedAt)}.
                </span>
              ) : (
                <span className="text-muted">No runs yet.</span>
              )}
            </p>
            <p className="mt-1 text-sm text-muted">
              {agent.runsInRange === 0
                ? "0 runs"
                : `${agent.runsInRange} runs · ${agent.success} success · ${agent.partial} partial · ${agent.failure} failed`}
            </p>
          </section>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {agent.metrics.map((metric) => (
              <article key={metric.key} className="rounded-2xl border border-line bg-surface p-4">
                <h3 className="text-xs font-medium tracking-[0.14em] text-muted uppercase">{metric.label}</h3>
                <p className="mt-2 font-mono text-3xl tabular-nums">{formatNumber(metric.value)}</p>
              </article>
            ))}
          </div>
          <Panel
            title={agent.primaryLabel}
            aside={report.range.bucketUnit === "hour" ? "Per hour" : "Per day"}
          >
            <Bars series={agent.series} />
          </Panel>
          {agent.brands.length > 0 ? (
            <Panel title="Drafts by profile">
              <SplitList items={agent.brands} />
            </Panel>
          ) : null}
          <Panel title="Runs" aside={primary ? primary.label : undefined}>
            <ActivityList items={agent.recent} />
          </Panel>
        </div>
      </div>
    </div>
  );
}

export async function PipelinePage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string | string[]; agent?: string | string[] }>;
}) {
  const loaded = await loadReport(searchParams);
  if (!loaded.ok) return <DataError message={loaded.message} live={loaded.mode === "sheets"} />;
  if (loaded.mode === "sheets") return <SheetPipeline snapshot={loaded.snapshot} />;
  const report = loaded.report;
  const stages = report.pipeline.stages;
  const top = stages[0]?.value ?? 0;
  const max = Math.max(...stages.map((stage) => stage.value), 1);
  return (
    <div className="space-y-6">
      <SampleNote report={report} />
      <PageHeader
        title="Pipeline"
        sourceLabel={report.source.label}
        lede={lede(report, "From a new lead to a booked meeting.")}
      />
      <Panel title="Funnel" aside="A lead is counted once at each stage">
        <ol className="space-y-5">
          {stages.map((stage, index) => {
            const previousStage = index === 0 ? null : stages[index - 1];
            return (
              <li key={stage.key}>
                <div className="flex items-baseline justify-between gap-3">
                  <h3 className="font-medium">{stage.label}</h3>
                  <p className="font-mono text-2xl tabular-nums">{formatNumber(stage.value)}</p>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-line">
                  <div className="h-full rounded-full bg-mark" style={{ width: `${(stage.value / max) * 100}%` }} />
                </div>
                <p className="mt-2 text-sm text-muted">{stage.description}</p>
                <p className="text-sm text-muted">
                  {previousStage
                    ? previousStage.key === "leadsFound"
                      ? `${formatPercent(stage.value, previousStage.value)} of leads found.`
                      : `${formatPercent(stage.value, previousStage.value)} of ${previousStage.label.toLowerCase()} · ${formatPercent(stage.value, top)} of leads found.`
                    : "Top of the pipeline."}
                </p>
              </li>
            );
          })}
        </ol>
      </Panel>
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Leads by list">
          <SplitList items={report.pipeline.verticals} />
        </Panel>
        <Panel title="Outreach by channel">
          <SplitList items={report.pipeline.channels} />
        </Panel>
      </div>
      <Panel title="Stage trend" aside={report.range.label}>
        <TrendChart points={chartPoints(report)} series={FUNNEL_SERIES} caption={chartCaption(report)} />
      </Panel>
    </div>
  );
}
