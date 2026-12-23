"use client";
import { useState } from "react";
import { Badge, Card, EmptyState, ErrorState, Loading, Select, SourceList, cx } from "@atlas/ui";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";

const DIR: Record<string, string> = { to_government: "Received by government services", from_government: "Provided by government services", mutual: "Both ways" };
const STRENGTH: Record<string, [string, "accent" | "neutral" | "caution"]> = { direct: ["Direct", "accent"], indirect: ["Indirect", "neutral"], conditional: ["Conditional", "caution"], insufficient_evidence: ["Not enough evidence", "caution"] };

export function SectorMatrix() {
  const { data, error, reload } = useApi<any>("/dependencies");
  const [s, set] = useUrlState({ direction: "", strength: "", sector: "" });
  const [local, setLocal] = useState("");
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Loading />;
  const rows = data.sectors.filter((x: any) => (!s.direction || x.direction === s.direction) && (!s.strength || x.strength === s.strength));
  const cur = data.sectors.find((x: any) => x.slug === (local || s.sector));
  const pick = (k: string) => { setLocal(k); set({ sector: k }); };
  return (
    <div className="space-y-5">
      <Card className="no-print"><div className="grid gap-3 sm:grid-cols-2 lg:max-w-xl"><Select label="Direction" value={s.direction} onChange={(v) => set({ direction: v })} options={[{ value: "", label: "Any" }, ...Object.entries(DIR).map(([value, label]) => ({ value, label }))]} />
        <Select label="Strength of link" value={s.strength} onChange={(v) => set({ strength: v })} options={[{ value: "", label: "Any" }, ...data.strengths.map((x: string) => ({ value: x, label: STRENGTH[x]?.[0] ?? x }))]} /></div></Card>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-sm"><caption className="mb-2 text-left text-sm text-muted">{rows.length} of {data.sectors.length} sectors. Select a name for the evidence.</caption>
          <thead><tr className="border-b border-line text-left text-xs text-muted"><th scope="col" className="py-2 pr-3">Sector</th><th scope="col" className="py-2 pr-3">What is exchanged</th><th scope="col" className="py-2 pr-3">Direction</th><th scope="col" className="py-2">Link</th></tr></thead>
          <tbody>{rows.map((x: any) => <tr key={x.slug} className={cx("border-b border-line align-top", cur?.slug === x.slug && "bg-accent-soft")}><th scope="row" className="py-2 pr-3 text-left font-medium"><button type="button" className="link text-left" aria-pressed={cur?.slug === x.slug} onClick={() => pick(x.slug)}>{x.name}</button></th><td className="py-2 pr-3">{x.exchanged}</td><td className="py-2 pr-3">{DIR[x.direction]}</td><td className="py-2"><Badge tone={STRENGTH[x.strength]?.[1]}>{STRENGTH[x.strength]?.[0]}</Badge></td></tr>)}</tbody></table></div>
          {!rows.length && <EmptyState title="No sector matches">Choose “Any” to see all fifteen.</EmptyState>}</Card>
        <Card aria-live="polite">{!cur ? <p className="text-sm text-muted">Select a sector to read the general continuity practice, the scope and what is uncertain.</p> : <div className="space-y-3 text-sm">
          <h2 className="text-lg font-semibold">{cur.name}</h2><p>{cur.description}</p><p><span className="font-medium">Continuity practice. </span>{cur.continuity_practice}</p><p><span className="font-medium">Uncertain. </span>{cur.uncertainty}</p><p><span className="font-medium">Scope. </span>{cur.scope}</p><p><span className="font-medium">Federal lead. </span>{cur.srma}</p><SourceList sources={cur.sources} /></div>}</Card>
      </div>
      <p className="text-sm text-muted">{data.note}</p>
      <details className="rounded-lg border border-line bg-surface p-4 text-sm"><summary className="cursor-pointer font-semibold text-accent">Data contract for other tools</summary><p className="mt-2">A versioned, read-only JSON file holds the public records and links. Connections to other Applied Insight projects are proposed and have not been tested against those applications.</p>
        <p className="mt-2 flex gap-4"><a className="link" href="/api/v1/contract">Contract data</a><a className="link" href="/api/v1/contract/schema">Schema</a><a className="link" href="/api/v1/graph/export">Graph export</a></p></details>
    </div>
  );
}
