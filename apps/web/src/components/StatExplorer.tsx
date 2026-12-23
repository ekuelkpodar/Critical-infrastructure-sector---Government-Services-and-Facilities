"use client";
import { useMemo } from "react";
import Link from "next/link";
import type { ObservationRow } from "@atlas/types";
import { Badge, Button, Card, CardTitle, EmptyState, ErrorState, Loading, Select, buttonClass, formatPeriod, formatValue } from "@atlas/ui";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";
import { BarChart, LineChart } from "./charts";
import { ObsTable } from "./tables";

type Metric = { slug: string; name: string; definition: string; unit: string; domain: string; methodology: string | null; limitations: string | null; universe: string | null; additive: boolean; observations: number; entities: { key: string; label: string }[]; levels: string[]; periods: string[] };
type Obs = { count: number; truncated: boolean; rows: ObservationRow[]; provenance: Record<string, any> };
const MAX = 6;
/** First categories shown for measures with long category lists. */
const FIRST: Record<string, string[]> = {
  "public-employment-fte": ["state-local:total", "state:total", "local:total"], "public-employment-headcount": ["state-local:total", "state:total", "local:total"], "public-payroll-march": ["state-local:total", "state:total", "local:total"],
  "federal-outlays": ["federal:health", "federal:education-training-employment-and-social-services", "federal:transportation", "federal:general-government"],
  "federal-receipts": ["federal:individual-income-taxes", "federal:corporation-income-taxes", "federal:customs-duties"],
  "government-units": ["government:county", "government:municipal", "government:township", "government:school-district", "government:special-district"],
  "federal-owned-operating-cost-rate": ["use:office", "use:courthouse", "use:museum", "use:school"], "federal-owned-area-by-use": ["use:office", "use:courthouse", "use:museum", "use:school"],
  "state-local-expenditure": ["education", "public-welfare", "highways", "police", "libraries", "parks"], "state-local-revenue": ["property-tax", "sales-tax", "individual-income-tax", "from-federal"],
};

function firstKeys(metric: string, keys: string[]): string[] {
  const want = FIRST[metric];
  if (!want) return keys.slice(0, 4);
  const combined = keys.some((k) => k.startsWith("state-local:")) ? "state-local:" : keys.some((k) => k.startsWith("state-local:")) ? "state-local:" : "local:";
  const out = want.map((w) => (w.includes(":") ? w : combined + w)).filter((k) => keys.includes(k));
  return out.length ? out : keys.slice(0, 4);
}

/** One measure, one place, up to six categories. The address keeps every choice, so a view can be shared and reproduced. */
export function StatExplorer({ domains, metrics: only, defaultMetric }: { domains: string[]; metrics?: string[]; defaultMetric?: string }) {
  const [s, set] = useUrlState({ metric: "", place: "", series: "", edition: "" });
  const metrics = useApi<{ metrics: Metric[] }>("/metrics");
  const avail = useMemo(() => (metrics.data?.metrics ?? []).filter((m) => (domains.includes(m.domain) || only?.includes(m.slug)) && m.observations > 0), [metrics.data, domains, only]);
  const metric = avail.find((m) => m.slug === s.metric) ?? avail.find((m) => m.slug === defaultMetric) ?? avail[0];
  const national = !!metric?.levels.includes("nation");
  const places = metric && metric.levels.some((l) => l !== "nation");
  const names = useApi<{ rows: ObservationRow[] }>(places ? "/observations?metric=resident-population&period=2025" : null);
  const place = s.place || (national ? "US" : "all");
  const ranking = place === "all";
  const obs = useApi<Obs>(metric ? `/observations?metric=${metric.slug}${ranking ? "" : `&region=${place}`}&limit=20000` : null);

  if (metrics.loading) return <Loading label="Loading measures" />;
  if (metrics.error) return <ErrorState message={metrics.error} onRetry={metrics.reload} />;
  if (!metric) return <EmptyState title="No statistics are available for this topic">See <Link className="link" href="/coverage">Coverage</Link> for the reason.</EmptyState>;

  const all = (obs.data?.rows ?? []).filter((r) => r.metric === metric.slug && (!ranking || r.region !== "US"));
  const entities = new Map(all.map((r) => [r.entity_key, r.entity_label ?? r.entity_key]));
  const keys = [...entities.keys()];
  const chosen = s.series.split(",").filter((k) => entities.has(k));
  const active = ranking ? (chosen.length ? chosen.slice(0, 1) : firstKeys(metric.slug, keys).slice(0, 1)) : chosen.length ? chosen : firstKeys(metric.slug, keys);
  const editions = [...new Set(all.map((r) => r.version))];
  const edition = editions.includes(s.edition) ? s.edition : editions[editions.length - 1];
  const inEdition = all.filter((r) => active.includes(r.entity_key) && r.version === edition);
  const periods = [...new Set(inEdition.map((r) => r.period))].sort();
  const latest = periods[periods.length - 1];
  const shown = ranking ? inEdition.filter((r) => r.period === latest) : inEdition;
  const ranked = [...shown].filter((r) => r.value !== null).sort((a, b) => b.value! - a.value!);
  const prov = Object.values(obs.data?.provenance ?? {})[0] as any;
  const source = prov ? `${prov.source.publisher}, ${prov.dataset.name}, edition ${edition}` : undefined;
  const placeName = ranking ? "States and territories" : place === "US" ? "United States" : names.data?.rows.find((r) => r.region === place)?.region_name ?? place;
  const label = (k: string) => entities.get(k) ?? k;
  const slot = (k: string) => Math.max(0, active.indexOf(k)) % 8;
  const takeaway = (() => {
    if (!shown.length) return null;
    if (ranking) return ranked.length ? `${ranked[0].region_name} has the largest published value in ${formatPeriod(latest)}: ${formatValue(ranked[0].value, metric.unit)}. A larger total often only means a larger place.` : null;
    const k = active[0]; const own = shown.filter((r) => r.entity_key === k && r.value !== null).sort((a, b) => a.period.localeCompare(b.period));
    if (!own.length) return null;
    const a = own[0], b = own[own.length - 1];
    if (a === b || !a.value) return `${label(k)}: ${formatValue(b.value, metric.unit)} in ${b.period}.`;
    const pct = (100 * (b.value! - a.value)) / a.value;
    const same = formatValue(a.value, metric.unit) === formatValue(b.value, metric.unit); const f = (v: number | null) => formatValue(v, metric.unit, { compact: !same });
    return `${label(k)} went from ${f(a.value)} in ${a.period} to ${f(b.value)} in ${b.period} (${formatValue(pct, "percent", { signed: true })}).`;
  })();
  const partial = metric.slug.startsWith("federal-") && latest && Number(latest) >= new Date().getUTCFullYear();

  return (
    <div className="space-y-5">
      <Card className="no-print">
        <div className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select label="Measure" value={metric.slug} onChange={(v) => set({ metric: v, series: "", edition: "", place: "" })} options={avail.map((m) => ({ value: m.slug, label: m.name }))} />
          {places && <Select label="Place" value={place} onChange={(v) => set({ place: v })} options={[...(national ? [{ value: "US", label: "United States" }] : []), { value: "all", label: "Rank states and territories" }, ...(names.data?.rows ?? []).filter((r) => r.region !== "US").map((r) => ({ value: r.region, label: r.region_name }))]} />}
          {keys.length > 1 && <Select label={ranking ? "Category" : `Add a category (up to ${MAX})`} value={ranking ? active[0] : ""} onChange={(v) => v && set({ series: ranking ? v : [...active.filter((x) => x !== v), v].slice(-MAX).join(",") })}
            options={[...(ranking ? [] : [{ value: "", label: "Choose…" }]), ...keys.map((k) => ({ value: k, label: label(k) }))]} />}
          {editions.length > 1 && <Select label="Edition" value={edition} onChange={(v) => set({ edition: v })} options={editions.map((e) => ({ value: e, label: e }))} />}
          <Button onClick={() => set({ metric: "", place: "", series: "", edition: "" })}>Reset</Button>
        </div>
        {!ranking && active.length > 0 && keys.length > 1 && (
          <ul aria-label="Categories shown" className="mt-3 flex flex-wrap gap-1.5">
            {active.map((k) => <li key={k}><button type="button" disabled={active.length === 1} onClick={() => set({ series: active.filter((x) => x !== k).join(",") })} className="rounded-full border border-line bg-surface px-2.5 py-1 text-xs hover:border-accent disabled:opacity-60">{label(k)}<span className="sr-only">, remove</span>{active.length > 1 && <span aria-hidden> ×</span>}</button></li>)}
          </ul>
        )}
      </Card>
      <Card>
        <CardTitle sub={`${placeName} · ${metric.unit}${periods.length ? ` · ${ranking ? formatPeriod(latest) : `${periods[0]}${periods.length > 1 ? ` to ${latest}` : ""}`}` : ""}`}
          action={<><a className={buttonClass("secondary", "sm")} href={`/api/v1/observations?metric=${metric.slug}${ranking ? "" : `&region=${place}`}&format=csv&limit=20000`} download>Download CSV</a>
            {places && <Link className={buttonClass("secondary", "sm")} href={`/atlas?metric=${metric.slug}`}>See on the map</Link>}</>}>{metric.name}</CardTitle>
        {takeaway && <p className="mb-3 max-w-[75ch] text-sm font-medium">{takeaway}</p>}
        {obs.loading && !obs.data ? <Loading rows={2} /> : obs.error ? <ErrorState message={obs.error} onRetry={obs.reload} /> : shown.length === 0 ? <EmptyState title="No value for this selection">This source does not publish the measure for {placeName}. It is missing, not zero.</EmptyState>
          : ranking ? <BarChart title={`${metric.name}, ${label(active[0])}, ${latest}`} unit={metric.unit} source={source} horizontal height={Math.max(220, Math.min(ranked.length, 15) * 26 + 40)} categories={ranked.slice(0, 15).map((r) => r.region_name)} series={[{ name: label(active[0]), data: ranked.slice(0, 15).map((r) => r.value) }]} />
          : periods.length > 3 ? <LineChart title={`${metric.name}, ${placeName}`} unit={metric.unit} source={source} zeroBased series={active.map((k) => ({ name: label(k), slot: slot(k), data: shown.filter((r) => r.entity_key === k).map((r) => [r.period, r.value] as [string, number | null]) }))} />
          : <BarChart title={`${metric.name}, ${placeName}`} unit={metric.unit} source={source} horizontal={active.length > 3} categories={active.map(label)} series={periods.map((p, i) => ({ name: p, slot: i, data: active.map((k) => shown.find((r) => r.entity_key === k && r.period === p)?.value ?? null) }))} />}
        {ranking && ranked.length > 15 && <p className="mt-2 text-xs text-muted">The chart shows the 15 largest of {ranked.length} published values. The table below has them all.</p>}
        {partial && <p className="mt-2 text-xs text-caution">The {latest} fiscal year may be incomplete or preliminary. Check the source before comparing it with earlier years.</p>}
      </Card>
      <Card>
        <CardTitle sub="Missing values are named, never shown as zero.">Values</CardTitle>
        <ObsTable caption={`${metric.name} values`} labelHeader={ranking ? "Place" : "Category"} rows={(ranking ? [...shown].sort((a, b) => (b.value ?? -1) - (a.value ?? -1)) : [...shown].reverse()).map((r) => ({ label: ranking ? r.region_name : r.entity_label ?? r.entity_key, period: r.period, value: r.value, unit: r.unit, suppression_status: r.suppression_status, quality_flag: r.quality_flag }))} />
      </Card>
      {prov && (
        <details className="rounded-lg border border-line bg-surface p-4 text-sm"><summary className="cursor-pointer font-medium text-accent">Definition, method and limits</summary>
          <div className="mt-3 grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p><span className="font-medium">Definition. </span>{metric.definition}</p>
              {metric.universe && <p><span className="font-medium">Counts. </span>{metric.universe}</p>}
              <p><span className="font-medium">Source. </span><a className="link" href={prov.source.url} target="_blank" rel="noreferrer noopener">{prov.source.name}</a>, {prov.source.publisher}. Edition {edition}, retrieved {prov.version.retrieved_at}.</p>
              <p className="flex flex-wrap gap-1.5"><Badge>{prov.dataset.update_frequency}</Badge>{!metric.additive && <Badge tone="caution">Categories overlap: do not add them up</Badge>}</p>
            </div>
            <div className="space-y-2">
              {(prov.dataset.methodology || metric.methodology) && <p><span className="font-medium">Method. </span>{prov.dataset.methodology ?? metric.methodology}</p>}
              <p><span className="font-medium">Limits. </span>{[metric.limitations, prov.dataset.limitations].filter(Boolean).join(" ")}</p>
            </div>
          </div>
        </details>
      )}
    </div>
  );
}
