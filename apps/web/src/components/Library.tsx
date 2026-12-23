import type { ReactNode } from "react";
import type { ContentListItem } from "@atlas/types";
import { Badge } from "@atlas/ui";
import { ContentBrowser, type Facet } from "./ContentBrowser";
import { getList } from "./content";
import { PageHeader, crumbsFor } from "./PageHeader";

/** A library module: header, optional notice and teaching material, then a searchable grid of published records. */
export async function Library({ href, title, description, table, qs = "", noun, notice, facets, metaKeys, filter, before, after, initial, badges }: {
  href: string; title: string; description: string; table: string; qs?: string; noun: string; notice?: ReactNode; facets?: Facet[];
  metaKeys?: { key: string; label?: string; tone?: "accent" | "neutral" | "caution" }[]; filter?: (i: ContentListItem) => boolean; before?: (items: ContentListItem[]) => ReactNode; after?: ReactNode; initial?: Record<string, string>; badges?: ReactNode;
}) {
  const list = await getList(table, qs);
  const items = filter ? list.items.filter(filter) : list.items;
  return (
    <div className="space-y-5">
      <PageHeader title={title} description={description} crumbs={crumbsFor(href)} badges={<><Badge>{items.length} {noun}</Badge>{badges}</>} />
      {notice}
      {before?.(items)}
      <section aria-label={`All ${noun}`}><ContentBrowser items={items} noun={noun} facets={facets} metaKeys={metaKeys} initial={initial} /></section>
      {after}
    </div>
  );
}
