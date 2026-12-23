"use client";
import Link from "next/link";
import { DataTable, formatValue, suppressionLabel } from "@atlas/ui";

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
