"use client";
import { useEffect, useRef, useState } from "react";
import type { GraphEdge, GraphNode } from "@atlas/types";
import { downloadBlob, useChartTheme } from "./theme";

/** Entity types are grouped into eight families; each has a fixed colour slot AND a shape, so identity never rests on colour alone. */
export const GRAPH_FAMILIES: { key: string; label: string; slot: number; shape: string; types: string[] }[] = [
  { key: "government", label: "Governments and roles", slot: 0, shape: "round-rectangle", types: ["Sector", "GovernmentUnit", "Jurisdiction", "AgencyRole", "WorkforceRole"] },
  { key: "service", label: "Services and programs", slot: 2, shape: "ellipse", types: ["Service", "Program", "DeliveryChannel"] },
  { key: "place", label: "Places", slot: 1, shape: "diamond", types: ["FacilityArchetype"] },
  { key: "tech", label: "Technology and records", slot: 6, shape: "hexagon", types: ["TechnologyClass", "RecordClass"] },
  { key: "money", label: "Accounts and awards", slot: 3, shape: "pentagon", types: ["BudgetAccount", "AwardCategory"] },
  { key: "control", label: "Controls and case studies", slot: 7, shape: "triangle", types: ["Control", "CaseStudy"] },
  { key: "rules", label: "Laws and guidance", slot: 4, shape: "rectangle", types: ["Statute", "Guidance"] },
  { key: "knowledge", label: "Topics, lessons and evidence", slot: 5, shape: "barrel", types: ["Topic", "Lesson", "Scenario", "Dataset", "Observation", "Source"] },
];
export function familyOf(type: string) { return GRAPH_FAMILIES.find((f) => f.types.includes(type)) ?? GRAPH_FAMILIES[7]; }

export type GraphViewProps = {
  nodes: GraphNode[]; edges: GraphEdge[];
  highlight?: string[]; selected?: string | null;
  onSelect?: (key: string | null) => void;
  layout?: "cose" | "concentric" | "breadthfirst" | "circle";
  height?: number; title: string;
};

export function GraphView({ nodes, edges, highlight = [], selected, onSelect, layout = "cose", height = 560, title }: GraphViewProps) {
  const el = useRef<HTMLDivElement>(null);
  const cy = useRef<any>(null);
  const theme = useChartTheme();
  const [failed, setFailed] = useState<string | null>(null);
  const selectRef = useRef(onSelect); selectRef.current = onSelect;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const cytoscape = (await import("cytoscape")).default;
        if (cancelled || !el.current) return;
        cy.current?.destroy();
        const degree = new Map<string, number>();
        for (const e of edges) { degree.set(e.source, (degree.get(e.source) ?? 0) + 1); degree.set(e.target, (degree.get(e.target) ?? 0) + 1); }
        const keys = new Set(nodes.map((n) => n.key));
        const c = cytoscape({
          container: el.current, minZoom: 0.15, maxZoom: 3, wheelSensitivity: 0.25,
          elements: [
            ...nodes.map((n) => ({ data: { id: n.key, label: n.label, type: n.type, family: familyOf(n.type).key, deg: degree.get(n.key) ?? 0 } })),
            ...edges.filter((e) => keys.has(e.source) && keys.has(e.target)).map((e) => ({ data: { id: `e${e.id}`, source: e.source, target: e.target, rel: e.rel, confidence: e.confidence } })),
          ],
          style: styles(theme),
          layout: layoutOptions(layout, nodes.length),
        });
        c.on("tap", "node", (ev: any) => selectRef.current?.(ev.target.id()));
        c.on("tap", (ev: any) => { if (ev.target === c) selectRef.current?.(null); });
        cy.current = c;
        applyFocus();
      } catch (e: any) { if (!cancelled) setFailed(e?.message ?? "Graph library failed to load"); }
    })();
    return () => { cancelled = true; cy.current?.destroy(); cy.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes, edges, layout]);

  useEffect(() => { cy.current?.style(styles(theme)); applyFocus(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [theme]);
  useEffect(() => { applyFocus(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [selected, highlight.join("|")]);

  function applyFocus() {
    const c = cy.current;
    if (!c) return;
    c.elements().removeClass("dim focus path");
    if (highlight.length) {
      const set = new Set(highlight);
      c.nodes().forEach((n: any) => { n.addClass(set.has(n.id()) ? "path" : "dim"); });
      c.edges().forEach((e: any) => { e.addClass(set.has(e.source().id()) && set.has(e.target().id()) ? "path" : "dim"); });
    }
    if (selected) {
      const n = c.getElementById(selected);
      if (n.nonempty()) {
        if (!highlight.length) { c.elements().addClass("dim"); n.closedNeighborhood().removeClass("dim"); }
        n.addClass("focus");
      }
    }
  }

  const btn = "rounded border border-line bg-surface px-2 py-1 text-xs font-medium text-muted hover:bg-surface-2 hover:text-fg";
  if (failed) return <p role="alert" className="rounded-lg border border-line p-4 text-sm text-muted">The graph could not be drawn ({failed}). Use the list view to explore the same relationships.</p>;
  return (
    <div>
      <div ref={el} role="application" aria-label={`${title}. Interactive network diagram; a list view of the same nodes is available below.`} className="rounded-lg border border-line bg-surface" style={{ height }} />
      <div className="no-print mt-2 flex flex-wrap gap-1.5">
        <button type="button" className={btn} onClick={() => cy.current?.fit(undefined, 30)}>Fit to view</button>
        <button type="button" className={btn} onClick={() => cy.current?.zoom({ level: cy.current.zoom() * 1.3, renderedPosition: { x: cy.current.width() / 2, y: cy.current.height() / 2 } })} aria-label="Zoom in">Zoom in</button>
        <button type="button" className={btn} onClick={() => cy.current?.zoom({ level: cy.current.zoom() / 1.3, renderedPosition: { x: cy.current.width() / 2, y: cy.current.height() / 2 } })} aria-label="Zoom out">Zoom out</button>
        <button type="button" className={btn} onClick={() => { const png = cy.current?.png({ output: "blob", bg: theme.surface, scale: 2, full: true }); if (png) downloadBlob("knowledge-graph.png", png); }}>PNG</button>
      </div>
    </div>
  );
}

function layoutOptions(name: string, n: number): any {
  if (name === "cose") return { name: "cose", animate: false, nodeRepulsion: () => (n > 80 ? 9000 : 60000), idealEdgeLength: () => (n > 80 ? 70 : 130), gravity: n > 80 ? 0.6 : 0.35, numIter: n > 250 ? 500 : 1000, padding: 24, nodeDimensionsIncludeLabels: n <= 80 };
  if (name === "concentric") return { name: "concentric", animate: false, padding: 24, minNodeSpacing: 18, concentric: (node: any) => node.data("deg"), levelWidth: (ns: any) => Math.max(1, ns.maxDegree() / 5) };
  if (name === "breadthfirst") return { name: "breadthfirst", animate: false, padding: 24, spacingFactor: 0.9, directed: false };
  return { name: "circle", animate: false, padding: 24 };
}

function styles(t: ReturnType<typeof useChartTheme>): any[] {
  const base: any[] = [
    { selector: "node", style: {
      width: "mapData(deg, 0, 40, 14, 44)", height: "mapData(deg, 0, 40, 14, 44)", "background-color": t.muted, "border-width": 2, "border-color": t.surface,
      label: "data(label)", color: t.fg, "font-size": 9, "text-wrap": "ellipsis", "text-max-width": 110, "text-valign": "bottom", "text-margin-y": 3,
      "min-zoomed-font-size": 8, "text-background-color": t.surface, "text-background-opacity": 0.75, "text-background-padding": 1,
    } },
    { selector: "edge", style: { width: 1, "line-color": t.line, "curve-style": "haystack", opacity: 0.8 } },
    { selector: "edge[confidence = 'low']", style: { "line-style": "dashed" } },
    { selector: ".dim", style: { opacity: 0.12, "text-opacity": 0 } },
    { selector: "node.path", style: { "border-color": t.fg, "border-width": 3, "font-size": 11, "font-weight": 600, "min-zoomed-font-size": 0 } },
    { selector: "edge.path", style: { "line-color": t.fg, width: 2.5, opacity: 1 } },
    { selector: "node.focus", style: { "border-color": t.fg, "border-width": 4, "font-size": 12, "font-weight": 700, "min-zoomed-font-size": 0, "z-index": 10 } },
  ];
  for (const f of GRAPH_FAMILIES) base.splice(1, 0, { selector: `node[family = '${f.key}']`, style: { "background-color": t.series[f.slot], shape: f.shape } });
  return base;
}
