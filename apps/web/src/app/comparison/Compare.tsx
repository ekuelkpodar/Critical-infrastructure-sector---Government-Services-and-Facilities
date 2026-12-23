"use client";
import type { Observation, ObservationRow } from "@atlas/types";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Loading, Select, SourceDrawer, formatValue, suppressionLabel } from "@atlas/ui";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";

type Metric = { slug: string; name: string; unit: string; periods: string[]; levels: string[]; observations: number; entities: { key: string; label: string }[] };
type Res = { a: Observation; b: Observation; allowed: boolean; reasons: string[]; difference: number | null; percent_change: number | null };
const START = { a: "public-employment-fte", ae: "state-and-local:total", ap: "2022", b: "public-employment-fte", be: "state-and-local:total", bp: "2023", place: "US" };
const PRESETS: [string, Partial<typeof START>][] = [
  ["Public jobs, 2022 and 2023", {}],
  ["Jobs and people employed", { b: "public-employment-headcount" }],
  ["State government and all governments in the state", { ae: "state:total", ap: "2023" }],
  ["Students and residents", { a: "public-school-enrollment", ae: "students:public-k12", ap: "2024", b: "resident-population", be: "population:resident", bp: "2024" }],
];

export function Compare() {
  const [s, set] = useUrlState(START);
  const m = useApi<{ metrics: Metric[] }>("/metrics");
  const places = useApi<{ rows: ObservationRow[] }>("/observations?metric=resident-population&period=2025");
  const list = (m.data?.metrics ?? []).filter((x) => x.observations > 0);
  const side = (k: "a" | "b") => { const met = list.find((x) => x.slug === s[k]) ?? list[0]; const e = met?.entities.find((x) => x.key === s[`${k}e`])?.key ?? met?.entities[0]?.key; const p = met?.periods.includes(s[`${k}p`]) ? s[`${k}p`] : met?.periods[met.periods.length - 1]; return { met, e, p }; };
  const A = side("a"), B = side("b");
  const ready = A.met && B.met;
  const r = useApi<Res>(ready ? `/compare?a=${A.met!.slug}&a_entity=${encodeURIComponent(A.e!)}&a_period=${A.p}&b=${B.met!.slug}&b_entity=${encodeURIComponent(B.e!)}&b_period=${B.p}&region=${encodeURIComponent(s.place)}` : null);
  if (m.error) return <ErrorState message={m.error} onRetry={m.reload} />;
  if (!ready) return <Loading label="Loading measures" />;
  const picker = (k: "a" | "b", x: typeof A, label: string) => (
    <fieldset className="space-y-3"><legend className="mb-2 text-sm font-semibold">{label}</legend>
      <Select label="Measure" value={x.met!.slug} onChange={(v) => set({ [k]: v, [`${k}e`]: "", [`${k}p`]: "" })} options={list.map((o) => ({ value: o.slug, label: o.name }))} />
      <div className="grid gap-3 sm:grid-cols-2"><Select label="Category" value={x.e!} onChange={(v) => set({ [`${k}e`]: v })} options={x.met!.entities.map((o) => ({ value: o.key, label: o.label }))} /><Select label="Period" value={x.p!} onChange={(v) => set({ [`${k}p`]: v })} options={x.met!.periods.map((p) => ({ value: p, label: p }))} /></div></fieldset>);
  const show = (o: Observation) => (
    <div className="rounded-md bg-surface-2 p-3"><p className="text-xs text-muted">{o.metric.name}, {o.entity.label}, {o.period}</p><p className="num text-2xl font-semibold">{o.value === null ? <span className="text-base">{suppressionLabel(o.suppression_status)}</span> : formatValue(o.value, o.unit)} <span className="text-sm font-normal text-muted">{o.value !== null && o.unit !== "USD" ? o.unit : ""}</span></p><SourceDrawer o={o} /></div>);
  return (
    <div className="space-y-5">
      <Card className="no-print"><div className="mb-4 flex flex-wrap gap-1.5">{PRESETS.map(([l, p]) => <Button key={l} size="sm" onClick={() => set({ ...START, ...p })}>{l}</Button>)}</div>
        <div className="grid gap-6 lg:grid-cols-2">{picker("a", A, "First figure")}{picker("b", B, "Second figure")}</div>
        <div className="mt-4 max-w-xs"><Select label="Place for both" value={s.place} onChange={(v) => set({ place: v })} options={(places.data?.rows ?? [{ region: "US", region_name: "United States" } as ObservationRow]).map((x) => ({ value: x.region, label: x.region_name }))} /></div></Card>
      <Card aria-live="polite"><CardTitle>Result</CardTitle>
        {r.loading && !r.data ? <Loading rows={1} /> : r.error ? <Callout tone="caution" title="No value for this selection">{r.error}. Some measures are published only for states, or only for the nation. Choose another place.</Callout> : r.data && <>
          <div className="grid gap-3 sm:grid-cols-2">{show(r.data.a)}{show(r.data.b)}</div>
          <div className="mt-4">{r.data.allowed ? <><p className="text-lg"><Badge tone="positive">Can be compared</Badge> <span className="num font-semibold">{r.data.difference! > 0 ? "+" : ""}{formatValue(r.data.difference, r.data.a.unit)}</span>{r.data.percent_change != null && <span className="text-muted"> ({formatValue(r.data.percent_change, "percent", { signed: true })})</span>}</p>{r.data.reasons.length > 0 && <ul className="mt-2 list-disc pl-5 text-sm">{r.data.reasons.map((x) => <li key={x}>{x}</li>)}</ul>}</>
            : <Callout tone="caution" title="These figures cannot be compared directly"><ul className="list-disc space-y-1 pl-4">{r.data.reasons.map((x) => <li key={x}>{x}</li>)}</ul></Callout>}</div></>}</Card>
      <Callout title="What a comparison cannot tell you">Spending, staffing and speed do not measure quality on their own. Two places can record the same work in different ways, serve different needs and have different costs.</Callout>
    </div>
  );
}
