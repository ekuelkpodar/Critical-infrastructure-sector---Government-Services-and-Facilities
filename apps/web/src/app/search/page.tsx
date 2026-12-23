import Link from "next/link";
import type { Metadata } from "next";
import { Badge, EmptyState } from "@atlas/ui";
import { PageHeader } from "@/components/PageHeader";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Search", robots: { index: false } };
type Hit = { key: string; type_label: string; title: string; summary: string; route: string };
export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const q = ((await searchParams).q ?? "").trim().slice(0, 200);
  const res = q.length >= 2 ? await api<{ count: number; results: Hit[] }>(`/search?q=${encodeURIComponent(q)}&limit=50`, { revalidate: 0 }) : null;
  return (
    <div>
      <PageHeader title={q ? `Search results for “${q}”` : "Search"} crumbs={[{ href: "/", label: "Home" }, { label: "Search" }]} actions={false} description={res ? `${res.results.length} results across published Atlas content.` : "Search published Atlas content."} />
      <form action="/search" role="search" className="mb-5 flex max-w-xl gap-2">
        <label className="flex-1"><span className="sr-only">Search the Atlas</span><input name="q" type="search" defaultValue={q} placeholder="Search chemicals, industries, controls, regulations, courses…" className="w-full rounded-md border border-line bg-surface px-3 py-2 text-sm" /></label>
        <button type="submit" className="rounded-md bg-accent px-4 py-2 text-sm font-medium text-accent-fg">Search</button>
      </form>
      {res && res.results.length === 0 && <EmptyState title="No results">Try a broader term, a synonym or a CAS number. Private assessments and unpublished records are never searchable.</EmptyState>}
      {res && res.results.length > 0 && (
        <ol className="space-y-2">{res.results.map((h) => (
          <li key={h.key}><Link href={h.route} className="group block rounded-lg border border-line bg-surface p-4 hover:border-accent">
            <span className="flex flex-wrap items-center gap-2"><span className="font-semibold group-hover:text-accent">{h.title}</span><Badge>{h.type_label}</Badge></span>
            <span className="mt-1 line-clamp-2 block text-sm text-muted">{h.summary}</span></Link></li>
        ))}</ol>
      )}
    </div>
  );
}
