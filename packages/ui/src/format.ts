import type { SuppressionStatus } from "@atlas/types";

const nf0 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function formatCompact(v: number): string {
  const a = Math.abs(v);
  if (a >= 1e12) return `${(v / 1e12).toFixed(2)} trillion`;
  if (a >= 1e9) return `${nf1.format(v / 1e9)} billion`;
  if (a >= 1e6) return `${nf1.format(v / 1e6)} million`;
  return nf0.format(v);
}

/** Format a value with its unit. Missing values are rendered as an em dash - never as 0. */
export function formatValue(v: number | null | undefined, unit?: string, opts: { compact?: boolean; signed?: boolean } = {}): string {
  if (v === null || v === undefined) return "—";
  const compact = opts.compact ?? true;
  switch (unit) {
    case "USD": return `$${compact ? formatCompact(v) : nf0.format(v)}`;
    case "percent": return `${opts.signed && v > 0 ? "+" : ""}${nf1.format(v)}%`;
    case "index": return nf1.format(v);
    case "USD per square foot": return `$${v.toFixed(2)}`;
    default: if (!Number.isInteger(v) && Math.abs(v) < 1000) return nf1.format(v); return compact && Math.abs(v) >= 1e6 ? formatCompact(v) : nf0.format(v);
  }
}

export function unitLabel(unit?: string): string {
  if (!unit || unit === "USD" || unit === "percent") return "";
  if (unit === "USD per square foot") return "per square foot";
  if (unit === "index") return "index";
  return unit;
}

export function formatPeriod(period: string, type?: string): string {
  if (/^\d{4}-\d{2}$/.test(period)) return `${MONTHS[Number(period.slice(5)) - 1]} ${period.slice(0, 4)}`;
  if (type === "interval") return period.replace("/", " to ");
  if (type === "cycle") return period.replace("-", "–");
  return period;
}

export function humanize(key: string): string {
  const s = key.replace(/[_-]+/g, " ").trim();
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function suppressionLabel(s: SuppressionStatus | string): string {
  switch (s) {
    case "suppressed_by_source": return "Withheld by the source";
    case "suppressed_by_platform": return "Suppressed by the Atlas (small cell)";
    case "not_available": return "Not available";
    case "not_reported": return "Not reported";
    case "not_applicable": return "Does not apply";
    case "unreliable": return "Published as unreliable";
    default: return "";
  }
}

export function cx(...parts: (string | false | null | undefined)[]): string { return parts.filter(Boolean).join(" "); }
