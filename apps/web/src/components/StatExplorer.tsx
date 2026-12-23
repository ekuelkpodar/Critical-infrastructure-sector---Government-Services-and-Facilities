"use client";
import { useMemo } from "react";
import Link from "next/link";
import type { ObservationRow } from "@atlas/types";
import { Badge, Callout, Card, CardTitle, EmptyState, ErrorState, Loading, Select, buttonClass, cx } from "@atlas/ui";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";
import { BarChart, LineChart } from "./charts";
import { ObsTable } from "./tables";

type Metric = { slug: string; name: string; definition: string; unit: string; domain: string; methodology: string | null; limitations: string | null; observations: number; entities: { key: string; label: string }[]; levels: string[]; periods: string[] };
type Obs = { count: number; truncated: boolean; rows: ObservationRow[]; provenance: Record<string, any> };
const MAX_SERIES = 6;

/** Explore national observations for the metrics of one domain. Datasets are never mixed in one chart. */
export function StatExplorer({ domains, defaultMetric, emptyHint }: { domains: string[]; defaultMetric?: string; emptyHint?: string }) {
  const [s, set] = useUrlState({ metric: "", dataset: "", series: "" });
  const metrics = useApi<{ metrics: Metric[] }>("/metrics");
  const avail = useMemo(() => (metrics.data?.metrics ?? []).filter((m) => domains.includes(m.domain) && m.observations > 0), [metrics.data, domains]);
  const unavailable = useMemo(() => (metrics.data?.metrics ?? []).filter((m) => domains.includes(m.domain) && m.observations === 0), [metrics.data, domains]);
  const metric = avail.find((m) => m.slug === s.metric) ?? avail.find((m) => m.slug === defaultMetric) ?? avail[0];
  const obs = useApi<Obs>(metric ? `/observations?metric=${metric.slug}&region=US&limit=5000` : null);

  const datasets = useMemo(() => Array.from(new Set((obs.data?.rows ?? []).map((r) => r.dataset))), [obs.data]);
  const dataset = datasets.includes(s.dataset) ? s.dataset : datasets.slice().sort((a, b) => count(obs.data!.rows, b) - count(obs.data!.rows, a))[0];
  const rows = useMemo(() => (obs.data?.rows ?? []).filter((r) => r.dataset === dataset), [obs.data, dataset]);
  const entities = useMemo(() => { const m = new Map<string, string>(); for (const r of rows) m.set(r.entity_key, r.entity_label ?? r.entity_key); return [...m.entries()]; }, [rows]);
  const chosen = s.series ? s.series.split(",").filter((k) => entities.some(([e]) => e === k)) : [];
  const active = chosen.length ? chosen : entities.slice(0, Math.min(4, entities.length)).map(([k]) => k);
  const shown = rows.filter((r) => active.includes(r.entity_key));
  const periods = Array.from(new Set(shown.map((r) => r.period))).sort();
  const prov = dataset ? obs.data?.provenance[dataset] : null;
  const toggle = (k: string) => { const next = active.includes(k) ? active.filter((x) => x !== k) : [...active, k].slice(-MAX_SERIES); set({ series: next.join(",") }); };

  if (metrics.loading) return <Loading label="Loading metrics" />;
  if (metrics.error) return <ErrorState message={metrics.error} onRetry={metrics.reload} />;
  if (!metric) return <EmptyState title="No statistics are loaded for this module">{emptyHint ?? "Load a dataset with the ingestion commands described in Data and Methodology."}</EmptyState>;
  const src = prov ? `${prov.source.publisher ?? prov.source.name}, ${prov.dataset.name} (retrieved ${prov.version.retrieved_at})` : undefined;
  // Entity colour slot is fixed by its position in the full entity list, so toggling a series never repaints the others.
  const slotOf = (k: string) => entities.findIndex(([e]) => e === k) % 8;

  return (
    <div className="space-y-5">
      <Card className="no-print">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <Select label="Indicator" value={metric.slug} onChange={(v) => set({ metric: v, dataset: "", series: "" })} options={avail.map((m) => ({ value: m.slug, label: `${m.name} (${m.unit})` }))} />
          {datasets.length > 1 && <Select label="Dataset (never mixed)" value={dataset} onChange={(v) => set({ dataset: v, series: "" })} options={datasets.map((d) => ({ value: d, label: obs.data?.provenance[d]?.dataset.name ?? d }))} />}
        </div>
        <p className="mt-3 text-sm text-muted"><span className="font-medium text-fg">{metric.name}.</span> {metric.definition}</p>
        {entities.length > 1 && (
          <div role="group" aria-label="Series" className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted">Series (up to {MAX_SERIES})</span>
            {entities.map(([k, label]) => <button key={k} type="button" aria-pressed={active.includes(k)} onClick={() => toggle(k)} className={cx("rounded-full border px-2.5 py-1 text-xs font-medium", active.includes(k) ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg")}>{label}</button>)}
          </div>
        )}
      </Card>

      <Card>
        <CardTitle sub={`United States · ${periods[0] ?? ""}${periods.length > 1 ? ` to ${periods[periods.length - 1]}` : ""} · ${metric.unit}`}
          action={<><a className={buttonClass("secondary", "sm")} href={`/api/v1/observations?metric=${metric.slug}&region=US&dataset=${dataset}&format=csv&limit=5000`} download>Download all as CSV</a>
            {metric.levels.includes("state") && <Link className={buttonClass("secondary", "sm")} href={`/atlas?metric=${metric.slug}`}>See by state</Link>}</>}>{metric.name}</CardTitle>
        {obs.loading && !obs.data ? <Loading rows={2} /> : obs.error ? <ErrorState message={obs.error} onRetry={obs.reload} /> : shown.length === 0 ? <p className="py-8 text-center text-sm text-muted">No observations for this selection.</p>
          : periods.length > 3
            ? <LineChart title={`${metric.name}, United States`} unit={metric.unit} source={src} zeroBased={metric.unit !== "index"} series={active.map((k) => ({ name: entities.find(([e]) => e === k)?.[1] ?? k, slot: slotOf(k), data: shown.filter((r) => r.entity_key === k).map((r) => [r.period, r.value] as [string, number | null]) }))} />
            : <BarChart title={`${metric.name}, United States`} unit={metric.unit} source={src} categories={active.map((k) => entities.find(([e]) => e === k)?.[1] ?? k)}
                series={periods.map((p, i) => ({ name: p, slot: i, data: active.map((k) => shown.find((r) => r.entity_key === k && r.period === p)?.value ?? null) }))} />}
        {obs.data?.truncated && <p className="mt-2 text-xs text-caution">Showing the first 5,000 observations.</p>}
      </Card>

      {prov && (
        <Card>
          <CardTitle>Source, methodology and limitations</CardTitle>
          <div className="grid gap-4 text-sm md:grid-cols-2">
            <div className="space-y-2">
              <p><span className="font-medium">Source. </span><a className="link" href={prov.source.url} target="_blank" rel="noreferrer noopener">{prov.source.name}</a> — {prov.source.publisher}</p>
              <p><span className="font-medium">Dataset. </span>{prov.dataset.name}, version {prov.version.label}. Retrieved {prov.version.retrieved_at}; last verified {prov.version.last_verified ?? "not yet verified"}.</p>
              {prov.dataset.coverage && <p><span className="font-medium">Coverage. </span>{prov.dataset.coverage}</p>}
              <p className="flex flex-wrap gap-1.5"><Badge>{prov.dataset.update_frequency ?? "Irregular"} updates</Badge><Badge>{prov.source.license}</Badge></p>
            </div>
            <div className="space-y-2">
              {(prov.dataset.methodology || metric.methodology) && <p><span className="font-medium">Methodology. </span>{prov.dataset.methodology ?? metric.methodology}</p>}
              <p><span className="font-medium">Limitations. </span>{[metric.limitations, prov.dataset.limitations].filter(Boolean).join(" ") || "None recorded."}</p>
            </div>
          </div>
        </Card>
      )}

      <Card>
        <CardTitle sub="Each observation keeps its own period and source flag. Missing values are labelled, never shown as zero.">Observations</CardTitle>
        <ObsTable caption={`${metric.name} observations`} rows={[...shown].reverse().map((r) => ({ label: r.entity_label ?? r.entity_key, period: r.period, value: r.value, unit: r.unit, suppression_status: r.suppression_status, quality_flag: r.quality_flag }))} />
      </Card>

      {unavailable.length > 0 && <Callout tone="caution" title="Registered but not loaded">{unavailable.map((m) => m.name).join("; ")}. These indicators are defined in the data dictionary but have no verified observations in this database, so nothing is shown for them.</Callout>}
    </div>
  );
}
const count = (rows: ObservationRow[], d: string) => rows.filter((r) => r.dataset === d).length;
