"use client";
import { useId, useRef } from "react";
import { CircleCheck, CircleHelp, X } from "lucide-react";
import type { Kpi, Observation } from "@atlas/types";
import { cx, formatPeriod, formatValue, humanize, suppressionLabel, unitLabel } from "./format";
import { Badge, DefinitionList, buttonClass } from "./primitives";

const PERIOD_KIND: Record<string, string> = { calendar_year: "Calendar year", fiscal_year: "Fiscal year", academic_year: "School year", school_year: "School year", election_cycle: "Election cycle" };

/** Everything a reader needs to judge a number: definition, period, scope, source, formula, filters, history, limits. */
export function ProvenanceDetails({ o }: { o: Observation }) {
  const query = new URLSearchParams({ metric: o.metric.slug, entity: o.entity.key, region: o.region.code, period: o.period });
  return (
    <div className="space-y-3 text-sm">
      <p><span className="font-medium">Definition. </span>{o.metric.definition}</p>
      <DefinitionList items={[
        ["Value", o.value === null ? `Missing: ${suppressionLabel(o.suppression_status) || "no value"}` : `${formatValue(o.value, o.unit, { compact: false })} ${unitLabel(o.unit)}`],
        ["Counts", o.metric.universe],
        ["Category", o.entity.label],
        ["Period", `${formatPeriod(o.period, o.period_type)} (${(PERIOD_KIND[o.period_type] ?? humanize(o.period_type)).toLowerCase()})`],
        ["Place", o.region.name],
        ["Coverage", o.coverage ?? o.dataset.coverage],
        ["How it was measured", o.estimate_status ? humanize(o.estimate_status) : null],
        ["Formula", o.numerator != null && o.denominator != null ? `${formatValue(o.numerator, undefined, { compact: false })} ÷ ${formatValue(o.denominator, undefined, { compact: false })}` : "Published value, not recalculated"],
        ["Changes made", o.transformation ?? "None. Units and labels were standardized"],
        ["Source", o.source.url ? <a key="s" className="link" href={o.source.url} target="_blank" rel="noreferrer noopener">{o.source.name}</a> : o.source.name],
        ["Publisher", o.source.publisher],
        ["Edition", `${o.dataset.name}, ${o.version.label}`],
        ["Retrieved", o.version.retrieved_at],
        ["Checked by a person", o.version.last_verified ?? "Not yet"],
        ["File checksum", o.version.checksum ? <code key="c" className="break-all text-xs">{o.version.checksum.slice(0, 16)}…</code> : null],
        ["Source flag", o.quality_flag],
        ["Note", o.note],
      ]} />
      {(o.dataset.methodology || o.metric.methodology) && <p><span className="font-medium">Method. </span>{o.dataset.methodology ?? o.metric.methodology}</p>}
      {(o.dataset.limitations || o.metric.limitations) && <p><span className="font-medium">Limits. </span>{[o.metric.limitations, o.dataset.limitations].filter(Boolean).join(" ")}</p>}
      <p className="rounded-md bg-surface-2 p-2 text-xs"><span className="font-medium">Exact filters: </span><a className="link break-all" href={`/api/v1/observations?${query}`}>{query.toString()}</a></p>
    </div>
  );
}

/** Side panel with the evidence behind one number. Uses the native dialog, so focus and Escape work without extra code. */
export function SourceDrawer({ o, label = "Definition and source", title }: { o: Observation; label?: string; title?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  return (
    <>
      <button type="button" className="no-print inline-flex min-h-6 items-center rounded text-xs font-medium text-accent underline underline-offset-2" aria-haspopup="dialog" onClick={() => ref.current?.showModal()}>
        {label}<span className="sr-only"> for {title ?? o.metric.name}</span>
      </button>
      <dialog ref={ref} className="drawer" aria-labelledby={`${id}-t`} onClick={(e) => { if (e.target === ref.current) ref.current?.close(); }}>
        <div className="flex min-h-full flex-col p-5">
          <div className="mb-3 flex items-start justify-between gap-3">
            <h2 id={`${id}-t`} className="text-lg font-semibold">{title ?? o.metric.name}</h2>
            <button type="button" className={buttonClass("ghost", "sm")} aria-label="Close source details" onClick={() => ref.current?.close()}><X size={16} aria-hidden /></button>
          </div>
          <ProvenanceDetails o={o} />
        </div>
      </dialog>
    </>
  );
}

export function StatCard({ kpi, className }: { kpi: Kpi; className?: string }) {
  const o = kpi.observation;
  const id = useId();
  const missing = o.value === null;
  return (
    <article className={cx("flex flex-col rounded-lg border border-line bg-surface p-4", className)} aria-labelledby={`${id}-l`}>
      <h3 id={`${id}-l`} className="text-sm font-medium text-muted">{kpi.label}</h3>
      <p className="num mt-1 text-2xl font-semibold tracking-tight text-fg">
        {missing ? <span className="text-muted">Not available</span> : formatValue(o.value, o.unit)}
        {!missing && unitLabel(o.unit) && <span className="ml-1.5 text-sm font-normal text-muted">{unitLabel(o.unit)}</span>}
      </p>
      <p className="mt-1 text-xs text-muted">
        <span className="font-medium text-fg">{formatPeriod(o.period, o.period_type)}{PERIOD_KIND[o.period_type] && o.period_type !== "calendar_year" ? ` ${PERIOD_KIND[o.period_type].toLowerCase()}` : ""}</span> · {o.region.name} · {o.source.publisher ?? o.source.name}
      </p>
      {missing && <p className="mt-1 text-xs text-caution">{suppressionLabel(o.suppression_status)}</p>}
      {o.metric.universe && <p className="mt-2 text-xs"><span className="font-medium">Counts: </span>{o.metric.universe}</p>}
      {kpi.note && <p className="mt-1 text-xs text-muted">{kpi.note}</p>}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
        {o.version.last_verified
          ? <Badge tone="positive"><CircleCheck size={12} aria-hidden />Reviewed {o.version.last_verified}</Badge>
          : <Badge tone="caution" title="Loaded from the official file and checked by software. No person has reviewed it yet."><CircleHelp size={12} aria-hidden />Machine-checked</Badge>}
        <SourceDrawer o={o} title={kpi.label} />
      </div>
    </article>
  );
}
