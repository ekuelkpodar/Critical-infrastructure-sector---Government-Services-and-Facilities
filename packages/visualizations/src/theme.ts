"use client";
import { useEffect, useState } from "react";

export type ChartTheme = {
  mode: "light" | "dark"; surface: string; fg: string; muted: string; line: string; accent: string;
  series: string[]; seq: string[]; divNeg: string; divMid: string; divPos: string; missing: string;
  positive: string; caution: string; danger: string; synthetic: string;
};

const FALLBACK: ChartTheme = {
  mode: "light", surface: "#ffffff", fg: "#16211e", muted: "#51605a", line: "#d5dbd3", accent: "#1d6354",
  series: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2", "#ec4647"],
  seq: ["#cce3fd", "#9dc8f7", "#6aabf1", "#338ced", "#2370cd", "#1757ac", "#0e3d7e"],
  divNeg: "#dc3c3d", divMid: "#e9edf2", divPos: "#257de0", missing: "#c8cec6",
  positive: "#04705a", caution: "#8a4b00", danger: "#b42318", synthetic: "#5b3fc4",
};

export function readTheme(): ChartTheme {
  if (typeof window === "undefined") return FALLBACK;
  const cs = getComputedStyle(document.documentElement);
  const v = (name: string, fb: string) => cs.getPropertyValue(name).trim() || fb;
  return {
    mode: document.documentElement.dataset.theme === "dark" ? "dark" : "light",
    surface: v("--surface", FALLBACK.surface), fg: v("--fg", FALLBACK.fg), muted: v("--muted", FALLBACK.muted), line: v("--line", FALLBACK.line),
    accent: v("--accent", FALLBACK.accent),
    series: FALLBACK.series.map((fb, i) => v(`--series-${i + 1}`, fb)),
    seq: FALLBACK.seq.map((fb, i) => v(`--seq-${i + 1}`, fb)),
    divNeg: v("--div-neg", FALLBACK.divNeg), divMid: v("--div-mid", FALLBACK.divMid), divPos: v("--div-pos", FALLBACK.divPos),
    missing: v("--missing", FALLBACK.missing), positive: v("--positive", FALLBACK.positive), caution: v("--caution", FALLBACK.caution),
    danger: v("--danger", FALLBACK.danger), synthetic: v("--synthetic", FALLBACK.synthetic),
  };
}

/** Current chart theme; updates when the user switches between light and dark. */
export function useChartTheme(): ChartTheme {
  const [theme, setTheme] = useState<ChartTheme>(FALLBACK);
  useEffect(() => {
    setTheme(readTheme());
    const mo = new MutationObserver(() => setTheme(readTheme()));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => mo.disconnect();
  }, []);
  return theme;
}

export function downloadBlob(name: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Cells that a spreadsheet would run as a formula are prefixed with an apostrophe. */
export function toCsv(columns: string[], rows: (string | number | null | undefined)[][]): string {
  const esc = (v: string | number | null | undefined) => { let s = v === null || v === undefined ? "" : String(v); if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [columns, ...rows].map((r) => r.map(esc).join(",")).join("\n");
}
