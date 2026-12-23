"use client";
import { useEffect, useId, useRef, useState } from "react";
import { type ChartTheme, downloadBlob, toCsv, useChartTheme } from "./theme";

export type ChartTable = { columns: string[]; rows: (string | number | null)[][] };
export type EChartProps = {
  /** Build the ECharts option from the active theme, so light and dark are both designed, not flipped. */
  option: (t: ChartTheme) => Record<string, any>;
  title: string;                 // accessible name and export file name
  description?: string;          // one-sentence text alternative
  height?: number;
  table?: ChartTable;            // accessible tabular alternative + CSV export
  source?: string;               // short source line shown under the chart and embedded in exports
  onClick?: (params: any) => void;
  deps?: unknown[];
};

const btn = "rounded border border-line bg-surface px-2 py-1 text-xs font-medium text-muted hover:bg-surface-2 hover:text-fg";

export function EChart({ option, title, description, height = 320, table, source, onClick, deps = [] }: EChartProps) {
  const el = useRef<HTMLDivElement>(null);
  const chart = useRef<any>(null);
  const theme = useChartTheme();
  const [showTable, setShowTable] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const id = useId();
  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  const applyRef = useRef<() => void>(() => {});

  useEffect(() => {
    let disposed = false;
    let ro: ResizeObserver | null = null;
    (async () => {
      try {
        const echarts = await import("echarts");
        if (disposed || !el.current) return;
        chart.current = echarts.init(el.current, undefined, { renderer: "svg" });
        chart.current.on("click", (p: any) => clickRef.current?.(p));
        ro = new ResizeObserver(() => chart.current?.resize());
        ro.observe(el.current);
        applyRef.current();   // the latest closure: theme may have resolved while the library loaded
      } catch (e: any) { setFailed(e?.message ?? "Chart library failed to load"); }
    })();
    return () => { disposed = true; ro?.disconnect(); chart.current?.dispose(); chart.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function apply() {
    if (!chart.current) return;
    const t = theme;
    const base = {
      backgroundColor: "transparent", color: t.series, animation: !window.matchMedia("(prefers-reduced-motion: reduce)").matches, animationDuration: 300,
      textStyle: { fontFamily: "ui-sans-serif, system-ui, sans-serif", color: t.fg },
      aria: { enabled: true, label: { description: description ?? title } },
    };
    chart.current.setOption({ ...base, ...option(t) }, true);
  }
  applyRef.current = apply;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(apply, [theme, ...deps]);

  const fileBase = title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "chart";

  function svgWithCaption(): string {
    const raw: string = chart.current.renderToSVGString();
    const w = chart.current.getWidth(), h = chart.current.getHeight(), extra = 54;
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const inner = raw.replace(/^<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h + extra}" viewBox="0 0 ${w} ${h + extra}">` +
      `<rect width="100%" height="100%" fill="${theme.surface}"/>` +
      `<text x="12" y="22" font-family="system-ui,sans-serif" font-size="14" font-weight="600" fill="${theme.fg}">${esc(title)}</text>` +
      `<g transform="translate(0,30)">${inner}</g>` +
      `<text x="12" y="${h + extra - 8}" font-family="system-ui,sans-serif" font-size="10" fill="${theme.muted}">${esc(source ? `Source: ${source}. ` : "")}Government Services and Facilities Intelligence Atlas · Applied Insight</text></svg>`;
  }
  function saveSvg() { downloadBlob(`${fileBase}.svg`, new Blob([svgWithCaption()], { type: "image/svg+xml" })); }
  function savePng() {
    const svg = svgWithCaption();
    const img = new Image();
    const w = chart.current.getWidth(), h = chart.current.getHeight() + 54, scale = 2;
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = w * scale; c.height = h * scale;
      const ctx = c.getContext("2d")!; ctx.scale(scale, scale); ctx.drawImage(img, 0, 0);
      c.toBlob((b) => b && downloadBlob(`${fileBase}.png`, b), "image/png");
    };
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
  function saveCsv() { if (table) downloadBlob(`${fileBase}.csv`, new Blob([toCsv(table.columns, table.rows) + (source ? `\n\n"Source: ${source.replace(/"/g, '""')}"\n` : "\n")], { type: "text/csv" })); }

  return (
    <figure className="min-w-0" aria-labelledby={`${id}-cap`}>
      <figcaption id={`${id}-cap`} className="sr-only">{title}. {description}</figcaption>
      {failed ? <p role="alert" className="rounded border border-line p-4 text-sm text-muted">The chart could not be drawn ({failed}). {table ? "The data table below contains the same information." : ""}</p>
        : <div ref={el} style={{ height, display: showTable ? "none" : "block" }} role="img" aria-label={`${title}. ${description ?? ""}`} />}
      {(showTable || failed) && table && (
        <div className="max-h-96 overflow-auto rounded border border-line" style={{ minHeight: failed ? undefined : Math.min(height, 240) }}>
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">{title}</caption>
            <thead className="sticky top-0 bg-surface-2 text-left text-xs text-muted"><tr>{table.columns.map((c) => <th key={c} scope="col" className="px-2 py-1.5 font-semibold">{c}</th>)}</tr></thead>
            <tbody>{table.rows.map((r, i) => <tr key={i} className="border-t border-line">{r.map((c, j) => <td key={j} className={`px-2 py-1 ${typeof c === "number" ? "num text-right" : ""}`}>{c === null ? "—" : typeof c === "number" ? c.toLocaleString() : c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      )}
      <div className="no-print mt-2 flex flex-wrap items-center gap-1.5">
        {source && <span className="mr-auto text-xs text-muted">Source: {source}</span>}
        {!source && <span className="mr-auto" />}
        {table && !failed && <button type="button" className={btn} aria-pressed={showTable} onClick={() => setShowTable((v) => !v)}>{showTable ? "Show chart" : "View as table"}</button>}
        {table && <button type="button" className={btn} onClick={saveCsv}>CSV</button>}
        {!failed && <><button type="button" className={btn} onClick={saveSvg} aria-label={`Download ${title} as SVG`}>SVG</button>
          <button type="button" className={btn} onClick={savePng} aria-label={`Download ${title} as PNG`}>PNG</button></>}
      </div>
    </figure>
  );
}
