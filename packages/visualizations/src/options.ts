import type { ChartTheme } from "./theme";

const compact = (v: number) => {
  const a = Math.abs(v);
  if (a >= 1e12) return `${+(v / 1e12).toFixed(1)}T`;
  if (a >= 1e9) return `${+(v / 1e9).toFixed(1)}B`;
  if (a >= 1e6) return `${+(v / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${+(v / 1e3).toFixed(0)}k`;
  return `${+v.toFixed(a < 10 ? 2 : 1)}`;
};
export const fmt = (v: number | null | undefined, unit = "") =>
  v === null || v === undefined ? "missing" : `${unit === "USD" ? "$" : ""}${compact(v)}${unit === "percent" ? "%" : ""}`;

const axis = (t: ChartTheme) => ({
  axisLine: { lineStyle: { color: t.line } }, axisTick: { show: false }, axisLabel: { color: t.muted, fontSize: 11 },
  splitLine: { lineStyle: { color: t.line, opacity: 0.6 } }, nameTextStyle: { color: t.muted, fontSize: 11 },
});
const tooltip = (t: ChartTheme, extra: Record<string, any> = {}) => ({
  backgroundColor: t.surface, borderColor: t.line, textStyle: { color: t.fg, fontSize: 12 }, confine: true, ...extra,
});
const legend = (t: ChartTheme, show: boolean, many = false) => ({ show, type: many ? "scroll" : "plain", top: 0, left: 0, icon: "roundRect", itemWidth: 12, itemHeight: 8, textStyle: { color: t.muted, fontSize: 12 } });

export type Series = { name: string; data: [string | number, number | null][]; slot?: number; band?: { low: (number | null)[]; high: (number | null)[] }; dashed?: boolean };

/** Line (or area) chart on a category axis. One y-axis only; gaps stay gaps (missing is never drawn as zero). */
export function lineOption(t: ChartTheme, o: { series: Series[]; unit?: string; area?: boolean; yName?: string; xName?: string; zeroBased?: boolean; markX?: { x: string | number; label: string }[] }) {
  const cats = Array.from(new Set(o.series.flatMap((s) => s.data.map((d) => String(d[0])))));
  const numeric = cats.every((c) => c !== "" && !Number.isNaN(Number(c)));
  cats.sort((a, b) => (numeric ? Number(a) - Number(b) : a.localeCompare(b)));
  const out: any[] = [];
  o.series.forEach((s, i) => {
    const color = t.series[(s.slot ?? i) % t.series.length];
    const map = new Map(s.data.map((d) => [String(d[0]), d[1]]));
    if (s.band) {
      const lowMap = new Map(s.data.map((d, k) => [String(d[0]), s.band!.low[k]]));
      const hiMap = new Map(s.data.map((d, k) => [String(d[0]), s.band!.high[k]]));
      out.push({ name: `${s.name} range`, type: "line", stack: `band-${i}`, data: cats.map((c) => lowMap.get(c) ?? null), lineStyle: { opacity: 0 }, symbol: "none", silent: true, tooltip: { show: false } });
      out.push({ name: `${s.name} range`, type: "line", stack: `band-${i}`, data: cats.map((c) => { const lo = lowMap.get(c), hi = hiMap.get(c); return lo == null || hi == null ? null : hi - lo; }),
        lineStyle: { opacity: 0 }, symbol: "none", areaStyle: { color, opacity: 0.16 }, silent: true, tooltip: { show: false } });
    }
    out.push({
      name: s.name, type: "line", data: cats.map((c) => map.get(c) ?? null), connectNulls: false, showSymbol: cats.length <= 30, symbolSize: 6,
      lineStyle: { width: 2, color, type: s.dashed ? "dashed" : "solid" }, itemStyle: { color }, emphasis: { focus: "series" },
      areaStyle: o.area ? { color, opacity: 0.14 } : undefined,
      markLine: i === 0 && o.markX?.length ? { silent: true, symbol: "none", lineStyle: { color: t.muted, type: "dashed" }, label: { color: t.muted, fontSize: 10, formatter: (p: any) => p.name },
        data: o.markX.map((m) => ({ xAxis: String(m.x), name: m.label })) } : undefined,
    });
  });
  return {
    grid: { left: 8, right: 16, top: o.series.length > 1 ? 34 : 14, bottom: o.xName ? 26 : 6, containLabel: true },
    legend: { ...legend(t, o.series.length > 1, o.series.length > 5), data: o.series.map((s) => s.name) },
    tooltip: tooltip(t, { trigger: "axis", axisPointer: { type: "line", lineStyle: { color: t.muted } },
      formatter: (ps: any[]) => `<b>${ps[0]?.axisValueLabel ?? ""}</b><br/>` + ps.filter((p) => !String(p.seriesName).endsWith(" range")).map((p) => `${p.marker} ${p.seriesName}: <b>${fmt(p.value, o.unit)}</b>`).join("<br/>") }),
    xAxis: { type: "category", data: cats, boundaryGap: false, name: o.xName, nameLocation: "middle", nameGap: 26, ...axis(t), splitLine: { show: false } },
    yAxis: { type: "value", scale: !o.zeroBased, name: o.yName, ...axis(t), axisLine: { show: false }, axisLabel: { color: t.muted, fontSize: 11, formatter: (v: number) => fmt(v, o.unit) } },
    series: out,
  };
}

/** Bar chart. `colors` assigns a fixed colour per category (colour follows the entity). Missing values get no bar. */
export function barOption(t: ChartTheme, o: { categories: string[]; series: { name: string; data: (number | null)[]; slot?: number }[]; unit?: string; horizontal?: boolean; stacked?: boolean; diverging?: boolean; labels?: boolean; yName?: string }) {
  const cat = { type: "category", data: o.categories, ...axis(t), splitLine: { show: false }, axisLabel: { color: t.muted, fontSize: 11, interval: 0, width: o.horizontal ? 190 : 90, overflow: "truncate" }, inverse: !!o.horizontal };
  const val = { type: "value", name: o.yName, ...axis(t), axisLine: { show: false }, axisLabel: { color: t.muted, fontSize: 11, formatter: (v: number) => fmt(v, o.unit) } };
  return {
    grid: { left: 8, right: o.labels ? 56 : 16, top: o.series.length > 1 ? 34 : 12, bottom: 6, containLabel: true },
    legend: legend(t, o.series.length > 1),
    tooltip: tooltip(t, { trigger: "axis", axisPointer: { type: "shadow" },
      formatter: (ps: any[]) => `<b>${ps[0]?.name ?? ""}</b><br/>` + ps.map((p) => `${p.marker} ${p.seriesName}: <b>${fmt(p.value, o.unit)}</b>`).join("<br/>") }),
    xAxis: o.horizontal ? val : cat, yAxis: o.horizontal ? cat : val,
    series: o.series.map((s, i) => ({
      name: s.name, type: "bar", stack: o.stacked ? "total" : undefined, barMaxWidth: 28, barGap: "8%",
      data: s.data.map((v) => o.diverging && v !== null ? { value: v, itemStyle: { color: v < 0 ? t.divNeg : t.divPos } } : v),
      itemStyle: { color: t.series[(s.slot ?? i) % t.series.length], borderRadius: o.stacked ? 0 : (o.horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]), borderColor: t.surface, borderWidth: o.stacked ? 1 : 0 },
      label: o.labels ? { show: true, position: o.horizontal ? "right" : "top", color: t.fg, fontSize: 11, formatter: (p: any) => fmt(p.value, o.unit) } : undefined,
    })),
  };
}

/** Readable ink for text drawn on a filled mark. */
export function inkOn(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return "#ffffff";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.3 ? "#0b1a30" : "#ffffff";
}

export type TreeNode = { name: string; value?: number; children?: TreeNode[]; id?: string; slot?: number };

export function treemapOption(t: ChartTheme, o: { data: TreeNode[]; unit?: string }) {
  return {
    tooltip: tooltip(t, { formatter: (p: any) => `<b>${p.name}</b><br/>${fmt(p.value, o.unit)} ${o.unit && o.unit !== "USD" ? o.unit : ""}` }),
    series: [{
      type: "treemap", roam: false, nodeClick: false, breadcrumb: { show: false }, left: 0, right: 0, top: 0, bottom: 0,
      itemStyle: { borderColor: t.surface, borderWidth: 0, gapWidth: 2 },
      levels: [{ itemStyle: { borderColor: t.surface, borderWidth: 0, gapWidth: 3 } }],
      label: { fontSize: 12, overflow: "truncate", formatter: (p: any) => `${p.name}\n${fmt(p.value, o.unit)}` },
      upperLabel: { show: false },
      data: o.data.map((d, i) => { const color = t.series[(d.slot ?? i) % t.series.length]; return { ...d, itemStyle: { color }, label: { color: inkOn(color) } }; }),
    }],
  };
}

export function sunburstOption(t: ChartTheme, o: { data: TreeNode[]; unit?: string }) {
  const paint = (nodes: TreeNode[], color?: string, depth = 0): any[] => nodes.map((n, i) => {
    const c = color ?? t.series[(n.slot ?? i) % t.series.length];
    return { ...n, itemStyle: { color: c, opacity: Math.max(0.45, 1 - depth * 0.22) }, label: { color: inkOn(c) }, children: n.children ? paint(n.children, c, depth + 1) : undefined };
  });
  return {
    tooltip: tooltip(t, { formatter: (p: any) => `<b>${p.name}</b>${p.value ? `<br/>${fmt(p.value, o.unit)} ${o.unit ?? ""}` : ""}` }),
    series: [{ type: "sunburst", radius: ["12%", "96%"], sort: undefined, nodeClick: "rootToNode", emphasis: { focus: "ancestor" },
      itemStyle: { borderColor: t.surface, borderWidth: 2 }, label: { fontSize: 10, minAngle: 9, overflow: "truncate", width: 70 },
      levels: [{}, { r0: "12%", r: "42%", label: { rotate: "tangential" } }, { r0: "42%", r: "72%" }, { r0: "72%", r: "96%", label: { show: false } }],
      data: paint(o.data) }],
  };
}

export function sankeyOption(t: ChartTheme, o: { nodes: { name: string; label: string; depth?: number; slot: number }[]; links: { source: string; target: string; value: number; label?: string; dashed?: boolean }[] }) {
  return {
    tooltip: tooltip(t, { formatter: (p: any) => p.dataType === "edge" ? `<b>${p.data.sourceLabel} → ${p.data.targetLabel}</b><br/>${p.data.note ?? ""}` : `<b>${p.data.display}</b>` }),
    series: [{
      type: "sankey", left: 4, right: 150, top: 8, bottom: 8, nodeWidth: 12, nodeGap: 9, draggable: false, layoutIterations: 48, emphasis: { focus: "adjacency" },
      label: { color: t.fg, fontSize: 11, formatter: (p: any) => p.data.display },
      lineStyle: { color: "source", opacity: t.mode === "dark" ? 0.32 : 0.26, curveness: 0.5 },
      data: o.nodes.map((n) => ({ name: n.name, display: n.label, ...(n.depth != null ? { depth: n.depth } : {}), label: { color: t.fg, textBorderWidth: 0 }, itemStyle: { color: t.series[n.slot % t.series.length], borderWidth: 0 } })),
      links: o.links.map(({ label, dashed, ...l }) => ({ ...l, note: label, ...(dashed ? { lineStyle: { opacity: 0.12 } } : {}) })),
    }],
  };
}

/** Break a long axis name into lines of about 16 characters so it stays inside the chart. */
function wrapLabel(name: string): string {
  const lines: string[] = [];
  for (const word of name.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && (last + " " + word).length <= 16) lines[lines.length - 1] = last + " " + word;
    else lines.push(word);
  }
  return lines.join("\n");
}

export function radarOption(t: ChartTheme, o: { indicators: string[]; max: number; series: { name: string; values: (number | null)[]; slot?: number }[] }) {
  return {
    legend: legend(t, o.series.length > 1),
    tooltip: tooltip(t, {}),
    radar: { indicator: o.indicators.map((name) => ({ name, max: o.max, min: 0 })), radius: "54%", splitNumber: o.max,
      axisName: { color: t.muted, fontSize: 10.5, lineHeight: 12, formatter: wrapLabel }, splitLine: { lineStyle: { color: t.line } }, axisLine: { lineStyle: { color: t.line } },
      splitArea: { areaStyle: { color: ["transparent"] } } },
    series: [{ type: "radar", symbolSize: 6, data: o.series.map((s, i) => {
      const color = t.series[(s.slot ?? i) % t.series.length];
      return { name: s.name, value: s.values.map((v) => v ?? 0), lineStyle: { width: 2, color }, itemStyle: { color }, areaStyle: { color, opacity: 0.14 } };
    }) }],
  };
}
