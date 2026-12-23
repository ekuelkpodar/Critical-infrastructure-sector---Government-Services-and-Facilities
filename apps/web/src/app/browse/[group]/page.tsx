import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { Icon } from "@/components/Icon";
import { PageHeader } from "@/components/PageHeader";
import { NAV } from "@/lib/nav";

type P = { params: Promise<{ group: string }> };
export function generateStaticParams() { return NAV.map((g) => ({ group: g.key })); }
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { group } = await params;
  const g = NAV.find((x) => x.key === group);
  return g ? { title: g.title, description: g.blurb } : { title: "Not found" };
}

export default async function Browse({ params }: P) {
  const { group } = await params;
  const g = NAV.find((x) => x.key === group);
  if (!g) notFound();
  return (
    <div>
      <PageHeader title={g.title} description={g.blurb} crumbs={[{ href: "/", label: "Home" }, { label: g.title }]} />
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {g.modules.map((m) => (
          <li key={m.href}>
            <Link href={m.href} className="group flex h-full items-start gap-3 rounded-lg border border-line bg-surface p-4 hover:border-accent">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-accent-soft text-accent"><Icon name={m.icon} size={18} /></span>
              <span><span className="block font-semibold group-hover:text-accent">{m.title}</span><span className="block text-sm text-muted">{m.purpose}</span><span className="mt-1 block text-xs text-muted">Module {m.n} of 36</span></span>
            </Link>
          </li>
        ))}
      </ul>
      <nav aria-label="Other groups" className="mt-8 flex flex-wrap gap-2 text-sm">
        {NAV.filter((x) => x.key !== g.key).map((x) => <Link key={x.key} href={`/browse/${x.key}`} className="rounded-full border border-line bg-surface px-3 py-1 text-muted hover:text-fg">{x.title}</Link>)}
      </nav>
    </div>
  );
}
