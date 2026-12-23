"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { Search } from "lucide-react";
import type { ContentListItem } from "@atlas/types";
import { useUrlState } from "@/lib/urlstate";
import { Badge, EmptyState, cx, inputClass } from "@atlas/ui";

export type Facet = { key: string; label: string; values?: { value: string; label: string }[] };

const NONE: Record<string, string> = {};
const CATEGORY: Facet[] = [{ key: "category", label: "Category" }];

/** Searchable, filterable card grid for a content library. Filtering happens in the browser on published records only. */
export function ContentBrowser({ items, facets = CATEGORY, initial = NONE, metaKeys = [], noun = "records", columns = 3 }: {
  items: ContentListItem[]; facets?: Facet[]; initial?: Record<string, string>; metaKeys?: { key: string; label?: string; tone?: "accent" | "neutral" | "caution" }[]; noun?: string; columns?: 2 | 3;
}) {
  // The filter text and choices stay in the address, so a view can be shared and survives Back.
  const defaults = useMemo(() => ({ q: "", ...Object.fromEntries(facets.map((f) => [f.key, initial[f.key] ?? ""])) }), [facets, initial]);
  const [state, setState] = useUrlState<Record<string, string>>(defaults);
  const [q, setLocal] = useState(state.q);
  const setQ = (v: string) => { setLocal(v); setState({ q: v }); };
  const sel = state;
  const setSel = (f: (s: Record<string, string>) => Record<string, string>) => setState(f(state));
  const options = useMemo(() => facets.map((f) => ({ ...f, values: f.values ?? Array.from(new Set(items.flatMap((i) => { const v = (i as any)[f.key]; return Array.isArray(v) ? v : v ? [v] : []; }))).map((v) => ({ value: String(v), label: String(v) })) })), [facets, items]);
  const shown = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return items.filter((i) => {
      for (const f of facets) { const want = sel[f.key]; if (!want) continue; const v = (i as any)[f.key]; if (Array.isArray(v) ? !v.includes(want) : String(v ?? "") !== want) return false; }
      if (!ql) return true;
      return `${i.name} ${i.summary ?? ""} ${i.category ?? ""} ${(i.topics ?? []).join(" ")}`.toLowerCase().includes(ql);
    });
  }, [items, q, sel, facets]);
  return (
    <div>
      <div className="no-print mb-4 space-y-3">
        <label className="relative block max-w-md">
          <span className="sr-only">Filter {noun}</span>
          <Search size={15} aria-hidden className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
          <input className={cx(inputClass, "pl-8")} type="search" placeholder={`Filter ${items.length} ${noun}…`} value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        {options.map((f) => f.values.length > 1 && (
          <div key={f.key} role="group" aria-label={f.label} className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-muted">{f.label}</span>
            <button type="button" aria-pressed={!sel[f.key]} onClick={() => setSel((s) => ({ ...s, [f.key]: "" }))} className={chip(!sel[f.key])}>All</button>
            {f.values.map((v) => <button key={v.value} type="button" aria-pressed={sel[f.key] === v.value} onClick={() => setSel((s) => ({ ...s, [f.key]: s[f.key] === v.value ? "" : v.value }))} className={chip(sel[f.key] === v.value)}>{v.label}</button>)}
          </div>
        ))}
      </div>
      <p role="status" aria-live="polite" className="mb-2 text-xs text-muted">Showing {shown.length} of {items.length} {noun}</p>
      {shown.length === 0 ? <EmptyState title={`No ${noun} match`}>Clear the filter or try a different term.</EmptyState> : (
        <ul className={cx("grid gap-3 sm:grid-cols-2", columns === 3 && "xl:grid-cols-3")}>
          {shown.map((i) => (
            <li key={i.slug}>
              <Link href={i.route} className="group flex h-full flex-col rounded-lg border border-line bg-surface p-4 hover:border-accent">
                <span className="font-semibold group-hover:text-accent">{i.name}</span>
                {i.summary && <span className="mt-1 line-clamp-3 text-sm text-muted">{i.summary}</span>}
                <span className="mt-auto flex flex-wrap gap-1.5 pt-3">
                  {i.category && <Badge>{i.category}</Badge>}
                  {metaKeys.map((m) => { const v = (i as any)[m.key]; return v ? <Badge key={m.key} tone={m.tone ?? "accent"}>{m.label ? `${m.label} ${v}` : String(v)}</Badge> : null; })}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
const chip = (on: boolean) => cx("rounded-full border px-2.5 py-1 text-xs font-medium", on ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg");
