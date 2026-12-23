"use client";
import { type ReactNode, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { cx } from "./format";

export type Column<T> = { key: string; header: string; cell?: (row: T) => ReactNode; value?: (row: T) => string | number | null | undefined; align?: "left" | "right"; width?: string };

/** Accessible sortable table. Null values always sort last and render as a dash, never as zero. */
export function DataTable<T>({ rows, columns, caption, pageSize = 25, initialSort, dense }: {
  rows: T[]; columns: Column<T>[]; caption: string; pageSize?: number; initialSort?: { key: string; dir: "asc" | "desc" }; dense?: boolean;
}) {
  const [sort, setSort] = useState(initialSort ?? null);
  const [page, setPage] = useState(0);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col) return rows;
    const get = col.value ?? ((r: T) => (r as any)[col.key]);
    return [...rows].sort((a, b) => {
      const x = get(a), y = get(b);
      if (x === null || x === undefined) return 1;
      if (y === null || y === undefined) return -1;
      const c = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
      return sort.dir === "asc" ? c : -c;
    });
  }, [rows, sort, columns]);
  const pages = Math.max(1, Math.ceil(sorted.length / pageSize));
  const p = Math.min(page, pages - 1);
  const view = sorted.slice(p * pageSize, (p + 1) * pageSize);
  const pad = dense ? "px-2 py-1" : "px-3 py-2";
  return (
    <div>
      <div className="overflow-x-auto rounded-lg border border-line">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-surface-2 text-left text-xs text-muted">
            <tr>{columns.map((c) => {
              const active = sort?.key === c.key;
              return (
                <th key={c.key} scope="col" style={{ width: c.width }} aria-sort={active ? (sort!.dir === "asc" ? "ascending" : "descending") : "none"} className={cx(pad, "font-semibold", c.align === "right" && "text-right")}>
                  <button type="button" className={cx("inline-flex items-center gap-1 rounded", c.align === "right" && "flex-row-reverse")}
                    onClick={() => { setPage(0); setSort(active ? { key: c.key, dir: sort!.dir === "asc" ? "desc" : "asc" } : { key: c.key, dir: c.align === "right" ? "desc" : "asc" }); }}>
                    {c.header}{active ? (sort!.dir === "asc" ? <ArrowUp size={12} aria-hidden /> : <ArrowDown size={12} aria-hidden />) : <ArrowUpDown size={12} aria-hidden className="opacity-50" />}
                  </button>
                </th>
              );
            })}</tr>
          </thead>
          <tbody>
            {view.map((r, i) => (
              <tr key={i} className="border-t border-line">
                {columns.map((c) => {
                  const v = c.cell ? c.cell(r) : (c.value ? c.value(r) : (r as any)[c.key]);
                  return <td key={c.key} className={cx(pad, "align-top", c.align === "right" && "num text-right")}>{v === null || v === undefined || v === "" ? <span className="text-muted">—</span> : v}</td>;
                })}
              </tr>
            ))}
            {view.length === 0 && <tr><td colSpan={columns.length} className="px-3 py-6 text-center text-muted">No rows match.</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <div className="no-print mt-2 flex items-center justify-between text-xs text-muted">
          <span>{sorted.length.toLocaleString()} rows · page {p + 1} of {pages}</span>
          <span className="flex gap-2">
            <button type="button" className="rounded border border-line px-2 py-1 disabled:opacity-40" disabled={p === 0} onClick={() => setPage(p - 1)}>Previous</button>
            <button type="button" className="rounded border border-line px-2 py-1 disabled:opacity-40" disabled={p >= pages - 1} onClick={() => setPage(p + 1)}>Next</button>
          </span>
        </div>
      )}
    </div>
  );
}
