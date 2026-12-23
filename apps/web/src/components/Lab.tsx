"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import type { SimulationModel, SimulationParam, SimulationResult } from "@atlas/types";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Loading, SyntheticBadge, buttonClass, inputClass } from "@atlas/ui";
import { downloadBlob, toCsv } from "@atlas/visualizations";
import { apiSend, useApi } from "@/lib/client";
import { paramsFromQuery, paramsToQuery, summaryRows } from "@/lib/labs";
import { BarChart, LineChart } from "./charts";

export const useModels = () => useApi<{ models: SimulationModel[] }>("/simulations");
type Run = { a: SimulationResult; b: SimulationResult };
type Sens = { base_result: number; rows: { parameter: string; title: string; low_setting: number; high_setting: number; low_result: number | null; high_result: number | null }[]; method: string };

export function ParamInputs({ model, value, onChange, idPrefix, title }: { model: SimulationModel; value: Record<string, number>; onChange: (v: Record<string, number>) => void; idPrefix: string; title: string }) {
  const field = (p: SimulationParam) => (
    <label key={p.name} htmlFor={`${idPrefix}-${p.name}`} className="block text-xs font-medium text-muted">{p.title}
      <input id={`${idPrefix}-${p.name}`} className={`${inputClass} mt-1 font-normal`} type="number" min={p.min} max={p.max} step={p.step} value={Number.isNaN(value[p.name]) ? "" : value[p.name]} onChange={(e) => onChange({ ...value, [p.name]: e.target.value === "" ? NaN : Number(e.target.value) })} />
      <span className="font-normal">{p.min} to {p.max}</span>
    </label>
  );
  return <fieldset className="min-w-0"><legend className="mb-2 text-sm font-semibold">{title}</legend><div className="grid gap-3 sm:grid-cols-2">{model.parameters.map(field)}</div></fieldset>;
}

/** Run a teaching model twice (baseline and changed plan) and compare the results. */
export function LabRunner({ slug, names = ["Baseline", "Changed"], embedded = false }: { slug: string; names?: [string, string]; embedded?: boolean }) {
  const models = useModels();
  const model = models.data?.models.find((m) => m.slug === slug);
  if (models.loading) return <Loading label="Loading model" rows={1} />;
  if (models.error || !model) return <ErrorState message={models.error ?? "Unknown model"} onRetry={models.reload} />;
  return <Runner key={slug} model={model} names={names} embedded={embedded} />;
}

function Runner({ model, names, embedded }: { model: SimulationModel; names: [string, string]; embedded: boolean }) {
  const qs = useSearchParams(); const pathname = usePathname();
  const hasPreset = [...qs.keys()].some((k) => k.startsWith("b_") || k.startsWith("a_"));
  const defaults = useMemo(() => paramsFromQuery(model, () => null), [model]);
  const example = { ...defaults, ...model.example_intervention };
  const [a, setA] = useState(() => paramsFromQuery(model, (k) => qs.get(k), "a_"));
  const [b, setB] = useState(() => (hasPreset ? paramsFromQuery(model, (k) => qs.get(k), "b_") : example));
  const [seed, setSeed] = useState(() => { const s = Number(qs.get("seed")); return Number.isInteger(s) && s > 0 ? s : 42; });
  const [run, setRun] = useState<Run | null>(null);
  const [sens, setSens] = useState<Sens | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const seq = useRef(0);

  async function go(pa = a, pb = b, sd = seed) {
    const id = ++seq.current; setBusy(true); setError(null); setSens(null);
    try {
      const [ra, rb] = await Promise.all([pa, pb].map((params) => apiSend<SimulationResult>("POST", `/simulations/${model.slug}/run`, { params, seed: sd })));
      if (id === seq.current) setRun({ a: ra, b: rb });
    } catch (e: any) { if (id === seq.current) { setRun(null); setError(e.message); } } finally { if (id === seq.current) setBusy(false); }
  }
  useEffect(() => { go(); /* first run shows the teaching case */ // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const reset = () => { setA(defaults); setB(example); setSeed(42); go(defaults, example, 42); };
  const link = () => { const p = new URLSearchParams([...paramsToQuery(model, a, "a_"), ...paramsToQuery(model, b, "b_")]); p.set("seed", String(seed)); if (![...p.keys()].some((k) => k.startsWith("b_"))) p.set(`b_${model.parameters[0].name}`, String(b[model.parameters[0].name])); return `${embedded ? `/simulation-lab/${model.slug}` : pathname}?${p}`; };
  const valid = [a, b].every((v) => model.parameters.every((p) => Number.isFinite(v[p.name]) && v[p.name] >= p.min && v[p.name] <= p.max));

  const key = run ? Object.keys(run.a.series)[0] : "";
  const line = (r: SimulationResult, name: string, slot: number) => { const s = r.series[key]; return { name, slot, data: r.time.map((t, i) => [t, s.mean[i]] as [number, number]), band: s.p5 && s.p95 ? { low: s.p5, high: s.p95 } : undefined, dashed: slot === 0 }; };
  const rows = run ? summaryRows(run.a.summary).map(([k, v], i) => [k, v, summaryRows(run.b.summary)[i]?.[1] ?? ""] as const) : [];
  const exportCsv = () => run && downloadBlob(`simulated-${model.slug}.csv`, new Blob([toCsv(["SIMULATED DATA", "model", "model_version", "seed", "plan", run.a.time_label ?? "time", key], ([["a", run.a, names[0]], ["b", run.b, names[1]]] as const).flatMap(([, r, n]) => r.time.map((t, i) => ["simulated", r.model, r.model_version, r.seed, n, t, r.series[key].mean[i]])))], { type: "text/csv" }));

  return (
    <div className="space-y-5">
      <Card className="no-print">
        <form onSubmit={(e) => { e.preventDefault(); if (!valid) return; go(); if (!embedded) window.history.replaceState(null, "", link()); }}>
          <div className="grid gap-6 lg:grid-cols-2"><ParamInputs model={model} value={a} onChange={setA} idPrefix="a" title={names[0]} /><ParamInputs model={model} value={b} onChange={setB} idPrefix="b" title={names[1]} /></div>
          <div className="mt-4 flex flex-wrap items-end gap-2">
            <label className="text-xs font-medium text-muted">Random seed<input className={`${inputClass} mt-1 w-28 font-normal`} type="number" min={1} max={999999} value={seed} onChange={(e) => setSeed(Number(e.target.value))} /></label>
            <Button type="submit" variant="primary" disabled={busy || !valid}>{busy ? "Running…" : "Run both"}</Button><Button onClick={reset}>Reset</Button>
            <Button onClick={async () => { try { await navigator.clipboard.writeText(new URL(link(), location.origin).href); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch {} }}>{copied ? "Copied" : "Copy link to these settings"}</Button>
            {embedded && <Link className={buttonClass()} href={`/simulation-lab/${model.slug}`}>Open the full lab</Link>}
          </div>
          {!valid && <p role="alert" className="mt-2 text-sm text-danger">Every setting needs a number inside its range.</p>}
        </form>
      </Card>
      {error && <ErrorState message={error} onRetry={() => go()} />}
      {run && (
        <Card aria-live="polite">
          <CardTitle sub={model.details.question} action={<><SyntheticBadge label="Simulated result" /><Button size="sm" onClick={exportCsv}>CSV</Button></>}>{run.a.headline.label}</CardTitle>
          <dl className="mb-4 grid gap-3 sm:grid-cols-3">
            {([["a", run.a, names[0]], ["b", run.b, names[1]]] as const).map(([k, r, n]) => <div key={k} className="rounded-md bg-surface-2 p-3"><dt className="text-xs text-muted">{n}</dt><dd className="num text-2xl font-semibold">{r.headline.value === null ? "Never" : r.headline.value.toLocaleString("en-US", { maximumFractionDigits: 1 })} <span className="text-sm font-normal text-muted">{r.headline.unit}</span></dd></div>)}
            <div className="rounded-md bg-surface-2 p-3"><dt className="text-xs text-muted">Difference</dt><dd className="num text-2xl font-semibold">{run.a.headline.value === null || run.b.headline.value === null ? "—" : `${run.b.headline.value - run.a.headline.value > 0 ? "+" : ""}${(run.b.headline.value - run.a.headline.value).toLocaleString("en-US", { maximumFractionDigits: 1 })}`}</dd></div>
          </dl>
          {run.a.time.length > 1 && key && <LineChart title={`Simulated ${key.replace(/_/g, " ")}`} description={`${names[0]} is dashed and ${names[1]} is solid.`} unit={run.a.units} xName={run.a.time_label} zeroBased series={[line(run.a, names[0], 0), line(run.b, names[1], 1)]} source="Simulated data, fictional inputs" />}
          <div className="mt-4 overflow-x-auto"><table className="w-full text-sm"><caption className="mb-1 text-left text-sm font-semibold">Results</caption><thead><tr className="border-b border-line text-left text-xs text-muted"><th scope="col" className="py-1.5 pr-3">Result</th><th scope="col" className="py-1.5 pr-3">{names[0]}</th><th scope="col" className="py-1.5">{names[1]}</th></tr></thead>
            <tbody>{rows.map(([k, x, y]) => <tr key={k} className="border-b border-line align-top"><th scope="row" className="py-1.5 pr-3 text-left font-normal">{k}</th><td className="num py-1.5 pr-3">{x}</td><td className={`num py-1.5 ${x !== y ? "font-semibold" : ""}`}>{y}</td></tr>)}</tbody></table></div>
          <div className="mt-4 grid gap-4 text-sm md:grid-cols-2">
            <div><h3 className="font-semibold">Why ({names[1].toLowerCase()})</h3><ul className="mt-1 list-disc space-y-1 pl-5">{run.b.explain.map((x) => <li key={x}>{x}</li>)}</ul></div>
            <div><h3 className="font-semibold">Formula</h3><p className="mt-1">{run.b.formula}</p><p className="mt-2 text-xs text-muted">Model version {run.b.model_version} · {run.b.mode} · seed {run.b.seed}</p>{run.b.percentile_note && <p className="mt-1 text-xs text-muted">{run.b.percentile_note}</p>}</div>
          </div>
        </Card>
      )}
      {!embedded && run && (
        <Card>
          <CardTitle sub="Which setting matters most to the changed plan?" action={<Button size="sm" onClick={async () => { try { setSens(await apiSend<Sens>("POST", `/simulations/${model.slug}/sensitivity`, { params: b, seed })); } catch (e: any) { setError(e.message); } }}>Test sensitivity</Button>}>Sensitivity</CardTitle>
          {!sens ? <p className="text-sm text-muted">Moves one lever at a time and reruns the model.</p> : <>
            <BarChart title={`Change in ${run.b.headline.label.toLowerCase()} by lever`} horizontal unit={run.b.headline.unit} categories={sens.rows.map((r) => r.title)} series={[{ name: "Lower setting", slot: 0, data: sens.rows.map((r) => r.low_result === null ? null : r.low_result - sens.base_result) }, { name: "Higher setting", slot: 1, data: sens.rows.map((r) => r.high_result === null ? null : r.high_result - sens.base_result) }]} source="Simulated data" />
            <p className="mt-2 text-xs text-muted">{sens.method}</p></>}
        </Card>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        <Card><h2 className="text-base font-semibold">Assumptions</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{model.details.assumptions.map((x) => <li key={x}>{x}</li>)}</ul></Card>
        <Callout tone="synthetic" title="Limits">{model.details.limits.join(" ")} All inputs are fictional. <Badge tone="synthetic">Model {model.model_version}</Badge></Callout>
      </div>
    </div>
  );
}
