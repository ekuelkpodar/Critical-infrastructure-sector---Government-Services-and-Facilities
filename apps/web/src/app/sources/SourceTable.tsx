"use client";
import { useState } from "react";
import { Card, DataTable, inputClass } from "@atlas/ui";

export function SourceTable({ rows }: { rows: any[] }) {
  const [q, setQ] = useState("");
  const shown = rows.filter((r) => `${r.name} ${r.publisher} ${r.notes ?? ""}`.toLowerCase().includes(q.trim().toLowerCase()));
  return <Card><label className="no-print mb-3 block max-w-md"><span className="sr-only">Find a source</span><input type="search" className={inputClass} placeholder="Find a source or publisher" value={q} onChange={(e) => setQ(e.target.value)} /></label>
    <DataTable caption="Sources" rows={shown} pageSize={30} initialSort={{ key: "publisher", dir: "asc" }} columns={[
      { key: "name", header: "Source", cell: (r) => r.url ? <a className="link" href={r.url} target="_blank" rel="noreferrer noopener">{r.name}</a> : r.name, value: (r) => r.name },
      { key: "publisher", header: "Publisher", value: (r) => r.publisher }, { key: "use", header: "Records citing it", align: "right", value: (r) => r.content_records_citing },
      { key: "datasets", header: "Datasets", align: "right", value: (r) => Array.isArray(r.datasets) ? r.datasets.length : r.datasets ?? 0 }, { key: "license", header: "Terms", value: (r) => r.license ?? "Not stated" }]} /></Card>;
}
