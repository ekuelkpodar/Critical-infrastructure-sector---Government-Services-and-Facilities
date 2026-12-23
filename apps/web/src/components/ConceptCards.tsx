import type { ContentListItem } from "@atlas/types";

/** Definitions with stable anchors such as #role-records-officer. */
export function ConceptCards({ items }: { items: ContentListItem[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {items.map((c) => { const x = c.details as { definition: string; distinguish_from: string; examples: string[]; limitations: string }; return (
        <article key={c.key} id={`${c.kind}-${c.slug}`} className="rounded-lg border border-line bg-surface p-4">
          <h3 className="font-semibold">{c.name}</h3><p className="mt-1 text-sm">{x.definition}</p>
          <p className="mt-2 text-sm"><span className="font-medium">Not the same as: </span>{x.distinguish_from}</p>
          <p className="mt-2 text-sm text-muted">Examples: {x.examples.join("; ")}.</p><p className="mt-1 text-xs text-muted">{x.limitations}</p>
        </article>); })}
    </div>
  );
}
