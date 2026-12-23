"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { AtlasRow, Observation } from "@atlas/types";
import { Button, Callout, Card, CardTitle, DataTable, EmptyState, ErrorState, Loading, Select, SourceDrawer, formatValue, inputClass, suppressionLabel } from "@atlas/ui";
import { ChoroplethMap, downloadBlob, toCsv } from "@atlas/visualizations";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";

type Layer = { metric: string; name: string; unit: string; domain: string; definition: string; limitations: string | null; periods: string[]; entities: { key: string; label: string }[]; derived?: boolean; universe?: string | null; period_type?: string };
type Options = { layers: Layer[]; geography: string };
type Data = { metric: any; period: string; entity: { key: string; label: string }; rows: AtlasRow[]; national: AtlasRow | null; coverage: string | null; provenance: any; derived: boolean; diverging: boolean };

const GROUPS = [["government", "Government units"], ["workforce", "Workforce"], ["finance", "Finance"], ["spending", "Federal awards"], ["education", "Education"], ["elections", "Election administration"], ["property", "Federal property"], ["heritage", "Heritage"], ["context", "Context"]] as const;
const REGION_METRICS = ["resident-population", "government-units", "public-employment-fte", "public-school-enrollment", "federal-award-obligations", "federal-building-area", "state-local-expenditure"];

/** `compact` keeps the map, its table and the state panel for the home page; the full atlas adds the method panel. */
export function AtlasExplorer({ compact = false }: { compact?: boolean }) {
  const [s, set] = useUrlState({ metric: "government-units", entity: "", period: "", state: "" });
  const [find, setFind] = useState("");
  const opts = useApi<Options>("/atlas/options");
  const layer = opts.data?.layers.find((l) => l.metric === s.metric) ?? opts.data?.layers[0];
  const metric = layer?.metric ?? s.metric;
  const period = layer ? (layer.periods.includes(s.period) ? s.period : layer.periods[layer.periods.length - 1]) : "";
  const preferred = layer?.entities.find((e) => /:(all|total|direct-general|general-revenue)$/.test(e.key) && /^(state-and-local|state-local|government|interest|award)/.test(e.key)) ?? layer?.entities.find((e) => /:(all|total|direct-general|general-revenue|owned)$/.test(e.key));
  const entity = layer ? (layer.entities.some((e) => e.key === s.entity) ? s.entity : preferred?.key ?? layer.entities[0]?.key ?? "") : s.entity;
  const data = useApi<Data>(layer && period ? `/atlas/data?metric=${metric}&entity=${encodeURIComponent(entity)}&period=${period}` : null);
  const region = useApi<any>(s.state ? `/atlas/region/${s.state}` : null);

  const ranked = useMemo(() => (data.data ? [...data.data.rows].filter((r) => r.value !== null).sort((a, b) => (b.value as number) - (a.value as number)) : []), [data.data]);
  const values = ranked.map((r) => r.value as number);
  const median = values.length ? (values.length % 2 ? values[(values.length - 1) / 2] : (values[values.length / 2 - 1] + values[values.length / 2]) / 2) : null;
  const missing = data.data ? data.data.rows.filter((r) => r.value === null).length : 0;
  const unit = data.data?.metric.unit ?? layer?.unit ?? "";

  if (opts.loading) return <Loading label="Loading map layers" />;
  if (opts.error || !opts.data) return <ErrorState message={opts.error ?? "No layers available"} onRetry={opts.reload} />;
  const allLayers = opts.data.layers;
  if (!allLayers.length) return <EmptyState title="No state data is available">See the <Link className="link" href="/coverage">Coverage</Link> page.</EmptyState>;

  function exportCsv() {
    if (!data.data) return;
    const d = data.data;
    downloadBlob(`atlas-${metric}-${d.period.replace("/", "-")}.csv`, new Blob([toCsv(["code", "place", "value", "unit", "missing_status", "source_flag", "period", "category", "edition", "source", "publisher", "source_url", "retrieved", "reviewed_by_person_on"],
      d.rows.map((r) => [r.code, r.name, r.value, unit, r.suppression_status, r.quality_flag, d.period, d.entity.label, d.provenance?.version?.label, d.provenance?.source?.name, d.provenance?.source?.publisher, d.provenance?.source?.url, d.provenance?.version?.retrieved_at, d.provenance?.version?.last_verified ?? "not yet"]))], { type: "text/csv" }));
  }

  return (
    <div className="space-y-5">
      <Card className="no-print">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="flex flex-col gap-1 text-xs font-medium text-muted">Measure
            <select className="w-full rounded-md border border-line bg-surface px-2.5 py-1.5 text-sm font-normal text-fg" value={metric} onChange={(e) => set({ metric: e.target.value, period: "", entity: "" })}>
              {GROUPS.map(([dom, label]) => <optgroup key={dom} label={label}>{allLayers.filter((l) => l.domain === dom).map((l) => <option key={l.metric} value={l.metric}>{l.name}</option>)}</optgroup>)}
            </select>
          </label>
          <Select label="Category" value={entity} onChange={(v) => set({ entity: v })} options={(layer?.entities ?? []).map((e) => ({ value: e.key, label: e.label }))} />
          <Select label={layer?.period_type === "fiscal_year" ? "Fiscal year" : layer?.period_type === "academic_year" ? "School year" : layer?.period_type === "election_cycle" ? "Election" : "Year"} value={period} onChange={(v) => set({ period: v })} options={(layer?.periods ?? []).map((p) => ({ value: p, label: p }))} />
          <div className="flex items-end"><Button onClick={() => { set({ metric: "", entity: "", period: "", state: "" }); setFind(""); }}>Reset</Button></div>
        </div>
        {layer && <p className="mt-3 text-sm text-muted"><span className="font-medium text-fg">{layer.name}.</span> {layer.definition}{layer.universe && <> <span className="font-medium text-fg">Counts:</span> {layer.universe}.</>}</p>}
      </Card>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardTitle sub={data.data ? `${data.data.entity.label} · ${data.data.period} · select a state for detail` : undefined}
            action={<Button size="sm" onClick={exportCsv} disabled={!data.data}>Download CSV</Button>}>{data.data?.metric.name ?? layer?.name ?? "Map"}</CardTitle>
          {data.loading && !data.data ? <Loading label="Loading map data" rows={2} /> : data.error ? <ErrorState message={data.error} onRetry={data.reload} />
            : data.data && <ChoroplethMap rows={data.data.rows} unit={unit} diverging={data.data.diverging} title={`${data.data.metric.name}, ${data.data.entity.label}, ${data.data.period}`} selected={s.state || null} onSelect={(code) => set({ state: code === s.state ? "" : code })} />}
          {data.data && (
            <p className="mt-2 text-xs text-muted">
              {data.data.national?.value != null && <>United States: <span className="num font-medium text-fg">{formatValue(data.data.national.value, unit)} {unit !== "USD" ? unit : ""}</span>. </>}
              {missing > 0 && <>{missing} of {data.data.rows.length} places have no published value and are shown in grey, not as zero. </>}
              Source: {data.data.provenance?.source?.publisher}, {data.data.provenance?.dataset?.name}.
            </p>
          )}
        </Card>

        <Card aria-live="polite">
          {!s.state ? (
            <>
              <CardTitle sub="Ten largest published values">Ranking</CardTitle>
              {median !== null && <p className="mb-2 rounded-md bg-surface-2 p-2 text-sm">Middle value of {ranked.length} places: <span className="num font-medium">{formatValue(median, unit)}</span></p>}
              {ranked.length ? <ol className="space-y-1 text-sm">{ranked.slice(0, 10).map((r, i) => (
                <li key={r.code}><button type="button" className="flex w-full items-baseline gap-2 rounded px-1 py-0.5 text-left hover:bg-surface-2" onClick={() => set({ state: r.code })}>
                  <span className="num w-5 text-xs text-muted">{i + 1}</span><span className="flex-1">{r.name}</span><span className="num font-medium">{formatValue(r.value, unit)}</span>
                </button></li>))}</ol> : <p className="text-sm text-muted">No published values for this selection.</p>}
              <p className="mt-3 text-xs text-muted">Larger totals mostly mean larger places. A ranking says nothing about quality, risk or security.</p>
            </>
          ) : region.loading ? <Loading label="Loading state" rows={2} /> : region.error || !region.data ? <ErrorState message={region.error ?? "Not found"} onRetry={region.reload} /> : (
            <RegionPanel data={region.data} onClose={() => set({ state: "" })} />
          )}
        </Card>
      </div>

      {data.data && (
        <Card>
          <CardTitle sub="The same data as the map, including territories that the map does not draw.">Table</CardTitle>
          <label className="no-print mb-3 block max-w-xs"><span className="sr-only">Find a state or territory</span><input type="search" className={inputClass} placeholder="Find a state or territory" value={find} onChange={(e) => setFind(e.target.value)} /></label>
          <DataTable caption={`${data.data.metric.name} by state and territory`} rows={data.data.rows.filter((r) => r.name.toLowerCase().includes(find.trim().toLowerCase()))} pageSize={compact ? 10 : 60} dense initialSort={{ key: "value", dir: "desc" }} columns={[
            { key: "name", header: "Place", cell: (r) => <button type="button" className="link" onClick={() => set({ state: r.code })}>{r.name}</button>, value: (r) => r.name },
            { key: "value", header: `${data.data.metric.name} (${unit})`, align: "right", cell: (r) => r.value === null ? <span className="text-muted">{suppressionLabel(r.suppression_status) || "Not available"}</span> : formatValue(r.value, unit, { compact: false }), value: (r) => r.value },
            ...(data.data.derived ? [{ key: "detail", header: "Detail" }] : []),
            { key: "quality_flag", header: "Source flag" },
          ]} />
        </Card>
      )}

      {!compact && data.data?.provenance?.source && (
        <Card>
          <CardTitle>About this measure</CardTitle>
          <div className="grid gap-4 text-sm md:grid-cols-2">
            <div className="space-y-2">
              <p><span className="font-medium">Definition. </span>{data.data.metric.definition}</p>
              {data.data.coverage && <p><span className="font-medium">Coverage. </span>{data.data.coverage}</p>}
              <p><span className="font-medium">Source. </span><a className="link" href={data.data.provenance.source.url} target="_blank" rel="noreferrer noopener">{data.data.provenance.source.name}</a>, {data.data.provenance.source.publisher}. Retrieved {data.data.provenance.version.retrieved_at}; reviewed by a person: {data.data.provenance.version.last_verified ?? "not yet"}.</p>
            </div>
            <div className="space-y-2">
              {data.data.provenance.dataset.methodology && <p><span className="font-medium">Methodology. </span>{data.data.provenance.dataset.methodology}</p>}
              <p><span className="font-medium">Limitations. </span>{[data.data.metric.limitations, data.data.provenance.dataset.limitations].filter(Boolean).join(" ")}</p>
            </div>
          </div>
        </Card>
      )}

      {!compact && ranked.length > 4 && data.data && (
        <Card><CardTitle sub="Each dot is one place. The dashed line marks the middle value.">Spread</CardTitle><Spread rows={ranked} median={median!} unit={unit} selected={s.state} title={`${data.data.metric.name}, ${data.data.period}`} onSelect={(c) => set({ state: c })} />
          <p className="mt-2 text-sm">{ranked[0].name} is {(ranked[0].value! / Math.max(median!, 1e-9)).toLocaleString("en-US", { maximumFractionDigits: 1 })} times the middle value.</p></Card>
      )}
      {!compact && <Callout title="What this map leaves out">{opts.data.geography} “State government” means the state’s own agencies. “All governments in a state” adds counties, cities, townships and districts. <Link className="link" href="/coverage">See what is missing</Link></Callout>}
      {compact && <p className="text-sm"><Link className="link" href={`/atlas?metric=${metric}`}>Open the full atlas</Link></p>}
    </div>
  );
}

/** Dot distribution on one axis. Every dot is a button-like target with a title; the table holds the same values. */
function Spread({ rows, median, unit, selected, title, onSelect }: { rows: AtlasRow[]; median: number; unit: string; selected: string; title: string; onSelect: (c: string) => void }) {
  const max = Math.max(...rows.map((r) => r.value as number)), min = Math.min(0, ...rows.map((r) => r.value as number));
  const x = (v: number) => 20 + (760 * (v - min)) / (max - min || 1);
  const placed: { r: AtlasRow; cx: number; cy: number }[] = [];
  for (const r of [...rows].sort((a, b) => a.value! - b.value!)) { const cx = x(r.value!); let k = 0; while (placed.some((p) => Math.abs(p.cx - cx) < 11 && Math.abs(p.cy - (118 - k * 11)) < 10) && k < 10) k++; placed.push({ r, cx, cy: 118 - k * 11 }); }
  return (
    <div className="overflow-x-auto"><svg viewBox="0 0 800 160" className="w-full min-w-[520px]" role="img" aria-label={`${title}. Middle value ${formatValue(median, unit)}, highest ${rows[0].name}.`}>
      <line x1="20" x2="780" y1="126" y2="126" stroke="var(--line)" /><line x1={x(median)} x2={x(median)} y1="8" y2="126" stroke="var(--muted)" strokeDasharray="4 4" />
      <text x={x(median) + 6} y="16" fontSize="11" fill="var(--muted)">Middle {formatValue(median, unit)}</text>
      {placed.map(({ r, cx, cy }) => <circle key={r.code} cx={cx} cy={cy} r={r.code === selected ? 7 : 5} fill="var(--series-1)" stroke="var(--surface)" strokeWidth="2" style={{ cursor: "pointer" }} onClick={() => onSelect(r.code)}><title>{`${r.name}: ${formatValue(r.value, unit)}`}</title></circle>)}
      <text x="20" y="146" fontSize="11" fill="var(--muted)">{formatValue(min, unit)}</text><text x="780" y="146" fontSize="11" textAnchor="end" fill="var(--muted)">{formatValue(max, unit)}</text>
    </svg></div>
  );
}

function RegionPanel({ data, onClose }: { data: any; onClose: () => void }) {
  const head: Observation[] = REGION_METRICS.map((m) => data.headline.find((o: Observation) => o.metric.slug === m)).filter(Boolean);
  const rest: Observation[] = data.headline.filter((o: Observation) => !head.includes(o));
  const row = (o: Observation) => (
    <div key={o.id} className="py-1.5"><dt className="text-muted">{o.metric.name} <span className="text-xs">({o.period}{o.entity.label && o.entity.label !== o.metric.name ? `, ${o.entity.label}` : ""})</span></dt>
      <dd className="num flex items-baseline justify-between gap-2 font-medium">{o.value === null ? <span className="font-normal text-muted">{suppressionLabel(o.suppression_status) || "Not available"}</span> : <span>{formatValue(o.value, o.unit)} {o.unit !== "USD" ? <span className="text-xs font-normal text-muted">{o.unit}</span> : null}</span>}<SourceDrawer o={o} label="Source" /></dd></div>);
  return (
    <div>
      <div className="mb-2 flex items-start justify-between gap-2">
        <div><h2 className="text-base font-semibold">{data.region.name}</h2><p className="text-xs text-muted">{data.region.level === "territory" ? "Territory" : `${data.region.census_region ?? ""} region`}</p></div>
        <Button size="sm" variant="ghost" onClick={onClose}>Back to ranking</Button>
      </div>
      <dl className="divide-y divide-line text-sm">{head.map(row)}</dl>
      {rest.length > 0 && <details className="mt-2 text-sm"><summary className="cursor-pointer font-medium text-accent">{rest.length} more measures</summary><dl className="divide-y divide-line">{rest.map(row)}</dl></details>}
      <p className="mt-3 text-xs text-muted">{data.note}</p>
    </div>
  );
}
