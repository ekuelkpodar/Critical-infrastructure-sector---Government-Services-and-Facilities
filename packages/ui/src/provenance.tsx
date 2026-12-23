"use client";
import { useId, useState } from "react";
import { ChevronDown, CircleCheck, CircleHelp } from "lucide-react";
import type { Kpi, Observation } from "@atlas/types";
import { cx, formatPeriod, formatValue, suppressionLabel, unitLabel } from "./format";
import { Badge, DefinitionList } from "./primitives";

/** Everything a reader needs to judge a number: definition, period, scope, source, verification, method, limits. */
export function ProvenanceDetails({ o }: { o: Observation }) {
  return (
    <div className="space-y-3 text-sm">
      <p><span className="font-medium">Definition. </span>{o.metric.definition}</p>
      <DefinitionList items={[
        ["Value", o.value === null ? `Missing — ${suppressionLabel(o.suppression_status) || "no value"}` : `${formatValue(o.value, o.unit, { compact: false })} ${unitLabel(o.unit)}`],
        ["Unit", o.unit],
        ["Reporting period", formatPeriod(o.period, o.period_type)],
        ["Geographic scope", o.region.name],
        ["Coverage", o.coverage],
        ["Data source", o.source.url ? <a className="link" href={o.source.url} target="_blank" rel="noreferrer noopener">{o.source.name}</a> : o.source.name],
        ["Publisher", o.source.publisher],
        ["Dataset", `${o.dataset.name} (version ${o.version.label})`],
        ["Retrieved", o.version.retrieved_at],
        ["Last verified", o.version.last_verified ?? "Not yet verified"],
        ["Source flag", o.quality_flag],
        ["Note", o.note],
      ]} />
      {(o.dataset.methodology || o.metric.methodology) && <p><span className="font-medium">Methodology. </span>{o.dataset.methodology ?? o.metric.methodology}</p>}
      {(o.dataset.limitations || o.metric.limitations) && <p><span className="font-medium">Limitations. </span>{[o.metric.limitations, o.dataset.limitations].filter(Boolean).join(" ")}</p>}
    </div>
  );
}

export function StatCard({ kpi, className }: { kpi: Kpi; className?: string }) {
  const o = kpi.observation;
  const [open, setOpen] = useState(false);
  const id = useId();
  const missing = o.value === null;
  return (
    <article className={cx("flex flex-col rounded-lg border border-line bg-surface p-4", className)} aria-labelledby={`${id}-l`}>
      <h3 id={`${id}-l`} className="text-sm font-medium text-muted">{kpi.label}</h3>
      <p className="num mt-1 text-2xl font-semibold tracking-tight text-fg">
        {missing ? <span className="text-muted">Not available</span> : formatValue(o.value, o.unit)}
        {!missing && unitLabel(o.unit) && o.unit !== "index" && <span className="ml-1.5 text-sm font-normal text-muted">{unitLabel(o.unit)}</span>}
      </p>
      <p className="mt-1 text-xs text-muted">
        <span className="font-medium text-fg">{formatPeriod(o.period, o.period_type)}</span> · {o.region.name} · {o.source.publisher ?? o.source.name}
      </p>
      {missing && <p className="mt-1 text-xs text-caution">{suppressionLabel(o.suppression_status)}</p>}
      {kpi.note && <p className="mt-2 text-xs text-muted">{kpi.note}</p>}
      <div className="mt-auto flex flex-wrap items-center gap-2 pt-3">
        {o.verification_status === "verified"
          ? <Badge tone="positive"><CircleCheck size={12} aria-hidden />Verified {o.version.last_verified}</Badge>
          : <Badge tone="caution"><CircleHelp size={12} aria-hidden />Unverified</Badge>}
        {o.quality_flag && <Badge title={o.quality_flag}>{o.quality_flag.length > 26 ? "Source flag" : o.quality_flag}</Badge>}
        <button type="button" className="no-print ml-auto inline-flex items-center gap-1 rounded text-xs font-medium text-accent" aria-expanded={open} aria-controls={`${id}-d`} onClick={() => setOpen((v) => !v)}>
          Definition and source<ChevronDown size={14} aria-hidden className={cx("transition-transform", open && "rotate-180")} />
        </button>
      </div>
      {open && <div id={`${id}-d`} className="mt-3 border-t border-line pt-3"><ProvenanceDetails o={o} /></div>}
    </article>
  );
}

export function NotAvailableCard({ label, reason }: { label: string; reason: string }) {
  return (
    <article className="rounded-lg border border-dashed border-line bg-surface p-4">
      <h3 className="text-sm font-medium text-muted">{label}</h3>
      <p className="mt-1 text-lg font-semibold text-muted">Not yet available</p>
      <p className="mt-1 text-xs text-muted">{reason}</p>
      <p className="mt-2 text-xs"><Badge tone="caution">Missing data — not zero</Badge></p>
    </article>
  );
}
