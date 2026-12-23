"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import "maplibre-gl/dist/maplibre-gl.css";
import type { AtlasRow } from "@atlas/types";
import { fmt } from "./options";
import { useChartTheme } from "./theme";

export type ChoroplethProps = {
  rows: AtlasRow[];
  unit: string;
  title: string;
  diverging?: boolean;
  selected?: string | null;
  onSelect?: (code: string) => void;
  geojsonUrl?: string;
  workerUrl?: string;
  height?: number;
};

/** Class breaks: quantiles for magnitudes, symmetric around zero for change. */
export function classBreaks(values: number[], diverging: boolean, classes = 5): number[] {
  const v = values.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return [];
  if (diverging) {
    // Symmetric around zero, placed at quantiles of the absolute change so the classes are populated.
    const a = v.map(Math.abs).sort((x, y) => x - y);
    const inner = a[Math.floor(a.length * 0.25)] || 1, outer = Math.max(a[Math.floor(a.length * 0.7)] || 2, inner * 1.5);
    const r = (x: number) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10);
    return [-r(outer), -r(inner), r(inner), r(outer)];
  }
  const out: number[] = [];
  for (let i = 1; i < classes; i++) {
    const q = v[Math.min(v.length - 1, Math.floor((i / classes) * v.length))];
    if (!out.length || q > out[out.length - 1]) out.push(q);
  }
  return out;
}
export function classIndex(value: number, breaks: number[]): number {
  let i = 0;
  while (i < breaks.length && value >= breaks[i]) i++;
  return i;
}

/** State-level choropleth. Aggregated statistics only: there are no point locations on this map by design. */
export function ChoroplethMap({ rows, unit, title, diverging = false, selected, onSelect, geojsonUrl = "/us-states.geojson", workerUrl = "/vendor/maplibre-gl-worker.mjs", height = 430 }: ChoroplethProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<any>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [hover, setHover] = useState<{ x: number; y: number; row: AtlasRow } | null>(null);
  const theme = useChartTheme();
  const byCode = useMemo(() => new Map(rows.map((r) => [r.code, r])), [rows]);
  const byCodeRef = useRef(byCode); byCodeRef.current = byCode;
  const selectRef = useRef(onSelect); selectRef.current = onSelect;

  const { breaks, palette } = useMemo(() => {
    const b = classBreaks(rows.filter((r) => r.value !== null).map((r) => r.value as number), diverging);
    const p = diverging
      ? [theme.divNeg, mix(theme.divNeg, theme.divMid, 0.55), theme.divMid, mix(theme.divPos, theme.divMid, 0.55), theme.divPos]
      : [theme.seq[0], theme.seq[2], theme.seq[3], theme.seq[5], theme.seq[6]].slice(0, b.length + 1);
    return { breaks: b, palette: p };
  }, [rows, diverging, theme]);

  useEffect(() => {
    let cancelled = false;
    let loaded = false;
    (async () => {
      try {
        const maplibregl = await import("maplibre-gl");
        maplibregl.setWorkerUrl(workerUrl);
        if (cancelled || !el.current) return;
        const m = new maplibregl.Map({
          container: el.current, attributionControl: false, dragRotate: false, pitchWithRotate: false, touchPitch: false, renderWorldCopies: false,
          style: { version: 8, sources: {}, layers: [{ id: "bg", type: "background", paint: { "background-color": "rgba(0,0,0,0)" } }] },
          bounds: [[-9.9, -6.3], [9.9, 6.3]], fitBoundsOptions: { padding: 12 }, maxBounds: [[-16, -11], [16, 11]], minZoom: 3, maxZoom: 8,
        });
        map.current = m;
        m.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-right");
        m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: "Boundaries: U.S. Census Bureau via us-atlas (Albers USA composite)" }));
        m.on("load", () => {
          m.addSource("states", { type: "geojson", data: geojsonUrl, promoteId: "fips" });
          m.addLayer({ id: "fill", type: "fill", source: "states", paint: { "fill-color": "#ccc" } });
          m.addLayer({ id: "line", type: "line", source: "states", paint: { "line-color": "#fff", "line-width": 0.8 } });
          m.addLayer({ id: "selected", type: "line", source: "states", filter: ["==", ["get", "fips"], ""], paint: { "line-color": "#000", "line-width": 2.5 } });
          m.on("mousemove", "fill", (e: any) => {
            const f = e.features?.[0]; const row = f && byCodeRef.current.get(f.properties.fips);
            m.getCanvas().style.cursor = row ? "pointer" : "";
            setHover(row ? { x: e.point.x, y: e.point.y, row } : null);
          });
          m.on("mouseleave", "fill", () => { m.getCanvas().style.cursor = ""; setHover(null); });
          m.on("click", "fill", (e: any) => { const f = e.features?.[0]; if (f) selectRef.current?.(f.properties.fips); });
          loaded = true;
          setReady(true);
        });
        m.on("error", (e: any) => { if (!cancelled && !loaded && e?.error?.message) setFailed(e.error.message); });
      } catch (e: any) { if (!cancelled) setFailed(e?.message ?? "Map could not start"); }
    })();
    return () => { cancelled = true; map.current?.remove(); map.current = null; };
  }, [geojsonUrl, workerUrl]);

  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    const expr: any[] = ["match", ["get", "fips"]];
    for (const r of rows) if (r.value !== null) expr.push(r.code, palette[Math.min(palette.length - 1, classIndex(r.value, breaks))]);
    expr.push(theme.missing);
    m.setPaintProperty("fill", "fill-color", expr.length > 3 ? expr : theme.missing);
    m.setPaintProperty("line", "line-color", theme.surface);
    m.setPaintProperty("selected", "line-color", theme.fg);
    m.setFilter("selected", ["==", ["get", "fips"], selected ?? ""]);
  }, [ready, rows, breaks, palette, theme, selected]);

  const labels = legendLabels(breaks, unit);
  if (failed) return <p role="alert" className="rounded-lg border border-line bg-surface-2 p-4 text-sm text-muted">The map could not be drawn in this browser ({failed}). The table below contains the same data.</p>;
  return (
    <div>
      <div className="relative overflow-hidden rounded-lg border border-line bg-surface-2" style={{ height }}>
        <div ref={el} style={{ height, width: "100%" }} role="application" aria-label={`${title}. Interactive map; the same values are available in the table below.`} />
        {hover && (
          <div className="pointer-events-none absolute z-10 max-w-56 rounded-md border border-line bg-surface px-2.5 py-1.5 text-xs shadow-md" style={{ left: Math.min(hover.x + 12, (el.current?.clientWidth ?? 300) - 190), top: hover.y + 12 }}>
            <p className="font-semibold">{hover.row.name}</p>
            <p className="num">{hover.row.value === null ? <span className="text-muted">{hover.row.suppression_status === "suppressed_by_platform" ? "Suppressed (small cell)" : hover.row.suppression_status === "suppressed_by_source" ? "Withheld by the source" : hover.row.suppression_status === "not_reported" ? "Not reported" : "No data"}</span> : `${fmt(hover.row.value, unit)}${unit !== "USD" && unit !== "percent" ? ` ${unit}` : ""}`}</p>
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted" aria-label="Map legend">
        {palette.map((c, i) => labels[i] !== undefined && <span key={i} className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-3 w-5 rounded-sm border border-line" style={{ background: c }} />{labels[i]}</span>)}
        <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block h-3 w-5 rounded-sm border border-line" style={{ background: theme.missing }} />No published value</span>
      </div>
    </div>
  );
}

function legendLabels(breaks: number[], unit: string): string[] {
  if (!breaks.length) return ["All values"];
  const f = (v: number) => fmt(v, unit);
  return [`Below ${f(breaks[0])}`, ...breaks.slice(0, -1).map((b, i) => `${f(b)} to ${f(breaks[i + 1])}`), `${f(breaks[breaks.length - 1])} and above`];
}

function mix(a: string, b: string, t: number): string {
  const p = (h: string) => { const x = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); };
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const [x, y] = [p(a), p(b)];
  return `#${x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
