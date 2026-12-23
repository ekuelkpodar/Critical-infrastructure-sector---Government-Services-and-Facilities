import type { SimulationModel } from "@atlas/types";

/** Lab settings travel in the address as plain numbers. Only known fields inside their bounds are read back. */
export function paramsFromQuery(model: SimulationModel, get: (k: string) => string | null, prefix = ""): Record<string, number> {
  return Object.fromEntries(model.parameters.map((p) => {
    const raw = get(prefix + p.name); const n = raw === null || raw === "" ? NaN : Number(raw);
    return [p.name, Number.isFinite(n) && n >= p.min && n <= p.max && (p.type === "number" || Number.isInteger(n)) ? n : p.default];
  }));
}
export function paramsToQuery(model: SimulationModel, params: Record<string, number>, prefix = ""): [string, string][] {
  return model.parameters.filter((p) => params[p.name] !== p.default).map((p) => [prefix + p.name, String(params[p.name])]);
}
const LABEL: Record<string, string> = { p5: "5th", p50: "median", p95: "95th" };
/** Flatten a result summary into rows of text. Ranges stay ranges; a value that never happens says so. */
export function summaryRows(summary: Record<string, unknown>): [string, string][] {
  const num = (v: unknown) => (typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 2 }) : v === true ? "Yes" : v === false ? "No" : v === null || v === undefined ? "Never" : String(v));
  const name = (k: string) => { const s = k.replace(/_/g, " "); return s[0].toUpperCase() + s.slice(1); };
  return Object.entries(summary).map(([k, v]) => {
    if (Array.isArray(v)) return [name(k), v.map(num).join(", ")];
    if (v && typeof v === "object") { const o = v as Record<string, unknown>; return [name(k), "mean" in o ? `${num(o.mean)} (${LABEL.p5} to ${LABEL.p95} percentile of trials: ${num(o.p5)} to ${num(o.p95)})` : Object.entries(o).map(([a, b]) => `${name(a)} ${num(b)}`).join("; ")]; }
    return [name(k), num(v)];
  });
}
