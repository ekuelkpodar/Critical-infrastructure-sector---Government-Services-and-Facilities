"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import type { GraphPayload } from "@atlas/types";
import { Badge, Button, Card, CardTitle, DataTable, ErrorState, Loading, Select, cx, inputClass } from "@atlas/ui";
import { GRAPH_FAMILIES, GraphView, familyOf, useChartTheme } from "@atlas/visualizations";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";

const REL_LABEL = (r: string) => r.toLowerCase().replace(/_/g, " ");

export function GraphExplorer() {
  const [s, set] = useUrlState({ families: "", rels: "", q: "", center: "", depth: "1", path: "", node: "", layout: "cose", view: "graph" });
  const theme = useChartTheme();
  const [draft, setDraft] = useState(s.q);
  // With nothing chosen, start from one service: the whole graph at once is unreadable.
  const start = !s.families && !s.rels && !s.q && !s.center && !s.path;
  const center = s.center || (start ? "service:public-records-request" : "");
  const fams = s.families ? s.families.split(",") : [];
  const types = fams.flatMap((f) => GRAPH_FAMILIES.find((x) => x.key === f)?.types ?? []);
  const qs = new URLSearchParams();
  if (s.path) qs.set("path", s.path);
  else {
    if (types.length) qs.set("types", types.join(","));
    if (s.rels) qs.set("rels", s.rels);
    if (s.q) qs.set("q", s.q);
    if (center) { qs.set("center", center); qs.set("depth", s.depth); }
  }
  qs.set("limit", "400");
  const g = useApi<GraphPayload>(`/graph?${qs}`);
  const selected = s.node || center;
  const node = useApi<any>(selected ? `/graph/node?key=${encodeURIComponent(selected)}` : null);
  const meta = g.data?.meta;
  const nodes = g.data?.nodes ?? [], edges = g.data?.edges ?? [];
  const highlight = useMemo(() => g.data?.highlight ?? [], [g.data]);
  const toggleFamily = (k: string) => set({ families: (fams.includes(k) ? fams.filter((f) => f !== k) : [...fams, k]).join(","), path: "" });

  return (
    <div className="space-y-5">
      <Card className="no-print space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <form className="flex min-w-56 flex-1 items-end gap-2" onSubmit={(e) => { e.preventDefault(); set({ q: draft.trim(), path: "", center: "" }); }}>
            <label className="flex flex-1 flex-col gap-1 text-xs font-medium text-muted">Find nodes
              <input className={inputClass} type="search" placeholder="e.g. library, grant, privacy" value={draft} onChange={(e) => setDraft(e.target.value)} />
            </label>
            <Button type="submit" variant="primary">Search</Button>
          </form>
          <Select label="Relationship" value={s.rels} onChange={(v) => set({ rels: v, path: "" })} options={[{ value: "", label: "All relationships" }, ...Object.entries(meta?.rels ?? {}).map(([k, n]) => ({ value: k, label: `${REL_LABEL(k)} (${n})` }))]} />
          <Select label="Layout" value={s.layout} onChange={(v) => set({ layout: v })} options={[{ value: "cose", label: "Clusters" }, { value: "concentric", label: "Rings (by connections)" }, { value: "breadthfirst", label: "Hierarchy" }, { value: "circle", label: "Circle" }]} />
          <Button onClick={() => { setDraft(""); set({ families: "", rels: "", q: "", center: "", path: "", node: "", depth: "1" }); }}>Reset</Button>
        </div>
        <div role="group" aria-label="Entity types" className="flex flex-wrap items-center gap-1.5">
          <span className="mr-1 text-xs font-medium text-muted">Show</span>
          {GRAPH_FAMILIES.map((f) => {
            const on = fams.includes(f.key);
            const count = f.types.reduce((a, t) => a + (meta?.types[t] ?? 0), 0);
            return (
              <button key={f.key} type="button" aria-pressed={on} onClick={() => toggleFamily(f.key)} className={cx("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium", on ? "border-fg bg-surface-2 text-fg" : "border-line bg-surface text-muted hover:text-fg")}>
                <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: theme.series[f.slot] }} />{f.label}<span className="num text-muted">{count}</span>
              </button>
            );
          })}
        </div>
        {meta && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium text-muted">Guided paths</span>
            {meta.guided_paths.map((p) => <button key={p.slug} type="button" title={p.description} aria-pressed={s.path === p.slug} onClick={() => set({ path: s.path === p.slug ? "" : p.slug, node: "", center: "", q: "" })}
              className={cx("rounded-full border px-2.5 py-1 text-xs font-medium", s.path === p.slug ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg")}>{p.title}</button>)}
          </div>
        )}
      </Card>

      {g.data?.path && <Card><h2 className="font-semibold">{g.data.path.title}</h2><p className="mt-1 text-sm text-muted">{g.data.path.description}</p>
        <ol className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">{g.data.path.keys.map((k, i) => { const n = nodes.find((x) => x.key === k); return <li key={k} className="flex items-center gap-1.5">{i > 0 && <span aria-hidden className="text-muted">→</span>}<button type="button" className="rounded-full border border-line px-2.5 py-0.5 hover:border-accent" onClick={() => set({ node: k })}>{n?.label ?? k}</button></li>; })}</ol></Card>}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Card>
          <CardTitle sub={g.data ? `${nodes.length} nodes and ${edges.length} relationships shown of ${meta!.total_nodes} and ${meta!.total_edges}${g.data.truncated ? ": narrow the filters to see everything in a selection" : ""}` : undefined}
            action={<><Button size="sm" aria-pressed={s.view === "list"} onClick={() => set({ view: s.view === "list" ? "graph" : "list" })}>{s.view === "list" ? "Show graph" : "View as list"}</Button>
              <a className="rounded border border-line bg-surface px-2 py-1 text-sm font-medium hover:bg-surface-2" href={`/api/v1/graph/export${types.length || s.rels ? `?${new URLSearchParams({ ...(types.length ? { types: types.join(",") } : {}), ...(s.rels ? { rels: s.rels } : {}) })}` : ""}`} download>Export JSON</a></>}>
            {center ? "Neighborhood" : s.path ? "Guided path" : "Graph"}
          </CardTitle>
          {g.loading && !g.data ? <Loading label="Loading graph" rows={3} /> : g.error ? <ErrorState message={g.error} onRetry={g.reload} /> : nodes.length === 0 ? <p className="py-10 text-center text-sm text-muted">No nodes match these filters.</p>
            : s.view === "list" ? (
              <DataTable caption="Graph nodes" rows={nodes} pageSize={25} dense initialSort={{ key: "label", dir: "asc" }} columns={[
                { key: "label", header: "Node", cell: (n) => <button type="button" className="link text-left" onClick={() => set({ node: n.key })}>{n.label}</button>, value: (n) => n.label },
                { key: "type", header: "Type", value: (n) => familyOf(n.type).label },
                { key: "deg", header: "Connections shown", align: "right", value: (n) => edges.filter((e) => e.source === n.key || e.target === n.key).length },
              ]} />
            ) : <GraphView title="Public services knowledge graph" nodes={nodes} edges={edges} highlight={highlight} selected={selected || null} onSelect={(k) => set({ node: k ?? "" })} layout={s.layout as any} />}
          <p className="mt-2 text-xs text-muted">Color and shape both show the kind of record. Dashed lines are lower-confidence relationships. Drag to pan, scroll to zoom, select a node for details.</p>
        </Card>

        <Card aria-live="polite">
          {!selected ? (
            <div className="text-sm text-muted">
              <h2 className="mb-1 text-base font-semibold text-fg">Details</h2>
              <p>Select a node to see what it is, how it connects, and the source behind each relationship.</p>
              <h3 className="mt-4 text-sm font-semibold text-fg">Legend</h3>
              <ul className="mt-1 space-y-1">{GRAPH_FAMILIES.map((f) => <li key={f.key} className="flex items-center gap-2"><span aria-hidden className="inline-block h-3 w-3 rounded-sm" style={{ background: theme.series[f.slot] }} />{f.label} <span className="text-xs">({f.shape.replace("-", " ")})</span></li>)}</ul>
            </div>
          ) : node.loading ? <Loading label="Loading node" rows={2} /> : node.error || !node.data ? <ErrorState message={node.error ?? "Not found"} onRetry={node.reload} /> : (
            <div>
              <div className="flex flex-wrap items-center gap-1.5"><Badge>{node.data.type.replace(/([a-z])([A-Z])/g, "$1 $2")}</Badge><Badge tone={node.data.classification === "synthetic" ? "synthetic" : "neutral"}>{node.data.classification.replace(/_/g, " ")}</Badge></div>
              <h2 className="mt-2 text-lg font-semibold">{node.data.label}</h2>
              {node.data.summary && <p className="mt-1 text-sm text-muted">{node.data.summary}</p>}
              <div className="no-print mt-3 flex flex-wrap gap-2">
                {node.data.route && <Link href={node.data.route} className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg">Open page</Link>}
                <Button size="sm" onClick={() => set({ center: node.data.key, node: "", path: "", q: "", families: "", depth: "1" })}>Focus on this</Button>
                {center === node.data.key && <Button size="sm" onClick={() => set({ center: center, depth: s.depth === "1" ? "2" : "1" })}>{s.depth === "1" ? "Expand to 2 steps" : "Back to 1 step"}</Button>}
              </div>
              <h3 className="mt-4 text-sm font-semibold">Relationships ({node.data.relationships.length})</h3>
              <ul className="mt-1 max-h-[26rem] space-y-2 overflow-y-auto pr-1 text-sm">
                {node.data.relationships.map((r: any) => (
                  <li key={r.id} className="rounded-md border border-line p-2">
                    <p><span className="text-xs text-muted">{r.direction === "out" ? REL_LABEL(r.rel) : `${REL_LABEL(r.rel)} (incoming)`} </span>
                      <button type="button" className="link text-left" onClick={() => set({ node: r.other.key })}>{r.other.label}</button></p>
                    <details className="mt-1 text-xs text-muted"><summary className="cursor-pointer py-1.5">Evidence, confidence {r.confidence}</summary>
                      <dl className="mt-1 space-y-0.5">
                        {r.evidence && <div><dt className="inline font-medium">Evidence: </dt><dd className="inline">{r.evidence}</dd></div>}
                        {r.source_identifier && <div><dt className="inline font-medium">Source: </dt><dd className="inline">{r.citation_url ? <a className="link" href={r.citation_url} target="_blank" rel="noreferrer noopener">{r.source_identifier}</a> : r.source_identifier}</dd></div>}
                        {r.review_date && <div><dt className="inline font-medium">Reviewed: </dt><dd className="inline">{r.review_date}</dd></div>}
                        {r.confidence_rationale && <div><dt className="inline font-medium">Why this confidence: </dt><dd className="inline">{r.confidence_rationale}</dd></div>}
                        {r.scope && <div><dt className="inline font-medium">Scope: </dt><dd className="inline">{r.scope}</dd></div>}
                        {r.assertion && <div><dt className="inline font-medium">Kind of statement: </dt><dd className="inline">{r.assertion}</dd></div>}
                        {r.verification_status && <div><dt className="inline font-medium">Status: </dt><dd className="inline">{r.verification_status}{r.review_state ? `, ${r.review_state === "validated" ? "pending editorial review" : r.review_state}` : ""}</dd></div>}
                        {(r.valid_from || r.valid_to) && <div><dt className="inline font-medium">Valid: </dt><dd className="inline">{r.valid_from ?? "…"} to {r.valid_to ?? "present"}</dd></div>}
                      </dl>
                    </details>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
