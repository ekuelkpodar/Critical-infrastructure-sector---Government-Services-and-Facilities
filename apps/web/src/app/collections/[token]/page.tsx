import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Badge, Card, SourceList } from "@atlas/ui";
import { PageHeader } from "@/components/PageHeader";
import { api, apiOrNull } from "@/lib/api";

type P = { params: Promise<{ token: string }> };
const get = (token: string) => apiOrNull<any>(`/collections/${encodeURIComponent(token)}`);
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const c = await get((await params).token).catch(() => null);
  return c ? { title: c.title, description: c.description ?? `A collection of ${c.items.length} Atlas pages.`, openGraph: { title: c.title, description: c.description ?? undefined, type: "article" } } : { title: "Not found" };
}
export default async function Page({ params }: P) {
  const c = await get((await params).token);
  if (!c) notFound();
  const resolved = c.items.length ? await api<{ items: any[] }>(`/resolve?paths=${encodeURIComponent(c.items.map((i: any) => i.path.split(/[?#]/)[0]).join(","))}`).catch(() => ({ items: [] })) : { items: [] };
  const info = new Map(resolved.items.map((r: any) => [r.path, r]));
  return (
    <article>
      <PageHeader title={c.title} description={c.description} crumbs={[{ href: "/", label: "Home" }, { href: "/collections", label: "Collections" }, { label: "Shared collection" }]} badges={<><Badge>{c.items.length} pages</Badge><Badge>Shared {String(c.created_at).slice(0, 10)}</Badge><Badge tone="accent">Public pages only</Badge></>} />
      <ol className="space-y-3">
        {c.items.map((i: any, n: number) => { const r: any = info.get(i.path.split(/[?#]/)[0]); return (
          <li key={i.path}><Card as="div">
            <p className="text-xs text-muted">{n + 1}. {r?.type ?? "Atlas page"}</p>
            <h2 className="text-base font-semibold"><Link className="link" href={i.path}>{i.title}</Link></h2>
            {i.note && <p className="mt-1 text-sm">{i.note}</p>}
            {r?.summary && <p className="mt-1 text-sm text-muted">{r.summary}</p>}
            {r?.sources?.length > 0 && <div className="mt-2"><SourceList sources={r.sources.slice(0, 4)} /></div>}
          </Card></li>); })}
      </ol>
      <p className="mt-5 text-xs text-muted">A reader chose these public pages. A collection cannot hold private assessments or unpublished records. Notes are the author’s own and were not checked by the Atlas.</p>
    </article>
  );
}
