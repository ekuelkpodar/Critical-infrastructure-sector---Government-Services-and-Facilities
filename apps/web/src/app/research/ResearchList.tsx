"use client";
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Badge, Select, cx, inputClass } from "@atlas/ui";
import { useUrlState } from "@/lib/urlstate";

type Work = { id: string; title: string; year: number | null; venue: string | null; authors: string[]; cited_by_count: number; topics: string[]; is_open_access: boolean; url: string | null; doi: string | null; theme: string; openalex_url: string; publication_type?: string | null; evidence_class: string; institutions?: string[]; is_retracted?: boolean };
const CLASS: Record<string, string> = { journal_or_book: "Journal article or book", preprint: "Preprint, not peer reviewed", report: "Report", review: "Review article" };

export function ResearchList({ items, themes }: { items: Work[]; themes: { name: string; count: number }[] }) {
  const [s, set] = useUrlState({ theme: "", kind: "", since: "", oa: "", institution: "" });
  const [q, setQ] = useState("");
  const { theme, kind } = s; const oa = s.oa === "1"; const since = Number(s.since) || 0;
  const setTheme = (v: string) => set({ theme: v });
  const insts = [...items.flatMap((w) => [...new Set(w.institutions ?? [])]).reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const shown = items.filter((w) => (!theme || w.theme === theme) && (!oa || w.is_open_access) && (!kind || w.evidence_class === kind) && (w.year ?? 0) >= since && (!s.institution || w.institutions?.includes(s.institution)) && (!q || `${w.title} ${w.authors.join(" ")} ${w.venue ?? ""} ${w.topics.join(" ")}`.toLowerCase().includes(q.toLowerCase())));
  const chip = (on: boolean) => cx("rounded-full border px-2.5 py-1 text-xs font-medium", on ? "border-transparent bg-accent text-accent-fg" : "border-line bg-surface text-muted hover:text-fg");
  return (
    <div>
      <div className="no-print mb-3 space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="block w-full max-w-md"><span className="sr-only">Filter publications</span><input className={inputClass} type="search" placeholder="Filter by title, author, venue or topic…" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={oa} onChange={(e) => set({ oa: e.target.checked ? "1" : "" })} />Open access only</label>
          <Select label="Type" value={kind} onChange={(v) => set({ kind: v })} options={[{ value: "", label: "All types" }, ...Object.entries(CLASS).map(([value, label]) => ({ value, label }))]} />
          <Select label="Published since" value={s.since} onChange={(v) => set({ since: v })} options={[{ value: "", label: "Any year" }, ...[2024, 2020, 2015, 2010].map((y) => ({ value: String(y), label: String(y) }))]} />
          <Select label="Institution" value={s.institution} onChange={(v) => set({ institution: v })} options={[{ value: "", label: "Any institution" }, ...insts.map(([n, c]) => ({ value: n, label: `${n} (${c})` }))]} />
        </div>
        <div role="group" aria-label="Theme" className="flex flex-wrap gap-1.5">
          <button type="button" aria-pressed={!theme} className={chip(!theme)} onClick={() => setTheme("")}>All themes</button>
          {themes.map((t) => <button key={t.name} type="button" aria-pressed={theme === t.name} className={chip(theme === t.name)} onClick={() => setTheme(theme === t.name ? "" : t.name)}>{t.name} <span className="num">{t.count}</span></button>)}
        </div>
      </div>
      <p role="status" aria-live="polite" className="mb-2 text-xs text-muted">Showing {shown.length} of {items.length} publications, most cited first within each theme</p>
      <ul className="space-y-2">
        {shown.map((w) => (
          <li key={`${w.theme}-${w.id}`} className="rounded-lg border border-line bg-surface p-4">
            <h3 className="font-medium">{w.url ? <a className="hover:text-accent" href={w.url} target="_blank" rel="noreferrer noopener">{w.title}<ExternalLink size={12} aria-hidden className="ml-1 inline" /></a> : w.title}</h3>
            <p className="mt-0.5 text-sm text-muted">{w.authors.slice(0, 4).join(", ")}{w.authors.length > 4 ? " et al." : ""}{w.venue ? ` · ${w.venue}` : ""}{w.year ? ` · ${w.year}` : ""}</p>
            <p className="mt-2 flex flex-wrap items-center gap-1.5"><Badge tone="accent">{w.theme}</Badge>{w.is_retracted && <Badge tone="danger">Retracted</Badge>}<Badge tone={w.evidence_class === "preprint" ? "caution" : "neutral"}>{CLASS[w.evidence_class] ?? w.evidence_class}</Badge>{w.is_open_access && <Badge tone="positive">Open access</Badge>}<Badge>{w.cited_by_count.toLocaleString()} citations</Badge>
              {w.topics.slice(0, 2).map((t) => <Badge key={t}>{t}</Badge>)}<a className="link ml-auto text-xs" href={w.openalex_url} target="_blank" rel="noreferrer noopener">Index record</a></p>
          </li>
        ))}
        {shown.length === 0 && <li className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-muted">No publications match.</li>}
      </ul>
    </div>
  );
}
