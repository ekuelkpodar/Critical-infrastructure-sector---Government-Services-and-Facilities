"use client";
import Link from "next/link";
import { DataTable, formatValue, suppressionLabel } from "@atlas/ui";

export function CrosswalkTable({ rows }: { rows: { system: string; code: string; title: string; note: string | null }[] }) {
  return <DataTable caption="Classification cross-reference" rows={rows} pageSize={20} columns={[{ key: "system", header: "System" }, { key: "code", header: "Code" }, { key: "title", header: "Title" }, { key: "note", header: "Note" }]} />;
}

export function IndustryTable({ rows, period }: { rows: { code: string; title: string; level: number; establishments: number | null }[]; period: string }) {
  return <DataTable caption="NAICS 325 categories" rows={rows} pageSize={60} dense initialSort={{ key: "code", dir: "asc" }} columns={[
    { key: "code", header: "NAICS", width: "6rem", cell: (r) => <Link className="link font-mono" href={`/industries/${r.code}`}>{r.code}</Link>, value: (r) => r.code },
    { key: "title", header: "Title", cell: (r) => <span style={{ paddingLeft: (r.level - 3) * 14 }}>{r.title}</span>, value: (r) => r.title },
    { key: "level", header: "Digits", align: "right", width: "5rem" },
    { key: "establishments", header: `Establishments (${period})`, align: "right", cell: (r) => r.establishments == null ? null : r.establishments.toLocaleString(), value: (r) => r.establishments },
  ]} />;
}

export type ObsTableRow = { label: string; period: string; value: number | null; unit: string; suppression_status: string; quality_flag?: string | null; href?: string };
export function ObsTable({ rows, caption, labelHeader = "Series", pageSize = 15 }: { rows: ObsTableRow[]; caption: string; labelHeader?: string; pageSize?: number }) {
  return <DataTable caption={caption} rows={rows} pageSize={pageSize} dense columns={[
    { key: "label", header: labelHeader, cell: (r) => r.href ? <Link className="link" href={r.href}>{r.label}</Link> : r.label, value: (r) => r.label },
    { key: "period", header: "Period" },
    { key: "value", header: "Value", align: "right", cell: (r) => r.value === null ? <span className="text-muted">{suppressionLabel(r.suppression_status) || "Missing"}</span> : formatValue(r.value, r.unit, { compact: false }), value: (r) => r.value },
    { key: "unit", header: "Unit" },
    { key: "quality_flag", header: "Source flag" },
  ]} />;
}
