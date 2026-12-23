"use client";
import { useState } from "react";
import type { ContentListItem } from "@atlas/types";
import { EmptyState, inputClass } from "@atlas/ui";

export function GlossaryList({ items }: { items: ContentListItem[] }) {
  const [q, setQ] = useState("");
  const shown = [...items].sort((a, b) => a.name.localeCompare(b.name)).filter((i) => `${i.name} ${(i.details as any).definition}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <div>
      <label className="no-print mb-3 block max-w-md"><span className="sr-only">Find a term</span><input type="search" className={inputClass} placeholder="Find a term" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <p role="status" className="mb-3 text-xs text-muted">Showing {shown.length} of {items.length} terms</p>
      {shown.length === 0 && <EmptyState title="No term matches">Try a shorter word.</EmptyState>}
      <ul className="grid gap-3 md:grid-cols-2">{shown.map((i) => { const d = i.details as any; return (
        <li key={i.slug} id={i.slug} className="rounded-lg border border-line bg-surface p-4"><h2 className="font-semibold"><a href={`#${i.slug}`}>{i.name}</a></h2><p className="mt-1 text-sm">{d.definition}</p>
          <p className="mt-2 text-sm"><span className="font-medium">Not the same as: </span>{d.not_the_same_as}</p><p className="mt-1 text-sm text-muted">Example: {d.example}</p></li>); })}</ul>
    </div>
  );
}
