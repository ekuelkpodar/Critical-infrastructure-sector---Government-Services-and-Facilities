"use client";
import { useState } from "react";
import { Button, Card, ErrorState, Loading, Select, formatValue, inputClass } from "@atlas/ui";
import { apiSend, useApi } from "@/lib/client";

type FieldDef = { name: string; title: string; default: any; kind: "number" | "text" | "list" };
type Result = { value: number | null; unit: string; equation: string; note: string; undefined: boolean; [k: string]: unknown };
type Calc = { slug: string; name: string; fields: FieldDef[]; example: Result };
const EXTRA: Record<string, string> = { unweighted_mean: "Average of the two percentages (misleading)", p90: "90th percentile (days)", sample_size: "Closed cases in the sample", share_open: "Share still open (%)", method: "Quantile method" };

export function Calculators({ only }: { only?: string[] }) {
  const { data, error, loading, reload } = useApi<{ calculators: Calc[]; note: string }>("/calculators");
  if (loading) return <Loading label="Loading calculators" rows={1} />;
  if (error || !data) return <ErrorState message={error ?? "Unavailable"} onRetry={reload} />;
  return <div className="space-y-3"><div className="grid gap-4 lg:grid-cols-2">{data.calculators.filter((c) => !only || only.includes(c.slug)).map((c) => <Calculator key={c.slug} calc={c} />)}</div><p className="text-xs text-muted">{data.note}</p></div>;
}

function Calculator({ calc }: { calc: Calc }) {
  const defaults = Object.fromEntries(calc.fields.map((f) => [f.name, Array.isArray(f.default) ? f.default.join(", ") : String(f.default)]));
  const [form, setForm] = useState<Record<string, string>>(defaults);
  const [res, setRes] = useState<Result | null>(calc.example);
  const [error, setError] = useState<string | null>(null);
  async function run(values: Record<string, string>) {
    setError(null);
    const body = Object.fromEntries(calc.fields.map((f) => [f.name, f.kind === "list" ? values[f.name].split(/[,\s]+/).filter(Boolean).map(Number) : f.kind === "text" ? values[f.name] : Number(values[f.name])]));
    try { setRes(await apiSend<Result>("POST", `/calculators/${calc.slug}`, body)); } catch (e: any) { setRes(null); setError(e.message); }
  }
  return (
    <Card as="form" aria-label={calc.name} onSubmit={(e: React.FormEvent) => { e.preventDefault(); run(form); }}>
      <h3 className="font-semibold">{calc.name}</h3>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        {calc.fields.map((f) => f.name === "measure"
          ? <Select key={f.name} label={f.title} value={form[f.name]} onChange={(v) => setForm({ ...form, [f.name]: v })} options={[{ value: "fte", label: "Full-time equivalents" }, { value: "headcount", label: "Headcount (not allowed)" }]} />
          : <label key={f.name} className="flex flex-col justify-end gap-1 text-xs font-medium text-muted">{f.title}<input className={inputClass} inputMode={f.kind === "list" ? "text" : "decimal"} required value={form[f.name]} onChange={(e) => setForm({ ...form, [f.name]: e.target.value })} /></label>)}
      </div>
      <div className="no-print mt-3 flex gap-2"><Button type="submit" variant="primary" size="sm">Calculate</Button><Button size="sm" onClick={() => { setForm(defaults); setRes(calc.example); setError(null); }}>Reset</Button></div>
      <div role="status" className="mt-3 rounded-md bg-surface-2 p-3 text-sm">
        {error && <p className="text-danger">{error}</p>}
        {res && <>
          <p className="num text-xl font-semibold">{res.undefined || res.value === null ? "Undefined" : `${calc.slug === "cost-per-completion" ? "$" : ""}${formatValue(res.value, undefined, { compact: false }) === String(Math.round(res.value)) ? formatValue(res.value) : res.value.toLocaleString("en-US", { maximumFractionDigits: 2 })}`} <span className="text-sm font-normal text-muted">{res.unit}</span></p>
          <p className="mt-1 break-words text-xs text-muted">{res.equation}</p>
          <p className="mt-1 text-xs">{res.note}</p>
          {Object.entries(EXTRA).filter(([k]) => res[k] !== undefined && res[k] !== null).map(([k, l]) => <p key={k} className="text-xs text-muted">{l}: <span className="num font-medium text-fg">{String(res[k])}</span></p>)}
        </>}
      </div>
    </Card>
  );
}
