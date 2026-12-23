import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { NAV, findModule } from "@/lib/nav";
import { PageActions } from "./PageActions";

export type Crumb = { href?: string; label: string };

/** Breadcrumbs for a module route: Home > Group > Module [> leaf]. */
export function crumbsFor(href: string, leaf?: string): Crumb[] {
  const m = findModule(href);
  const out: Crumb[] = [{ href: "/", label: "Home" }];
  if (m) { out.push({ href: `/browse/${m.group.key}`, label: m.group.title }); out.push(leaf ? { href: m.module.href, label: m.module.title } : { label: m.module.title }); }
  if (leaf) out.push({ label: leaf });
  return out;
}
export const groupOf = (key: string) => NAV.find((g) => g.key === key);

export function PageHeader({ title, description, crumbs, badges, children, path, actions = true }: {
  title: string; description?: ReactNode; crumbs: Crumb[]; badges?: ReactNode; children?: ReactNode; path?: string; actions?: boolean;
}) {
  return (
    <div className="mb-5">
      <nav aria-label="Breadcrumb" className="no-print mb-2">
        <ol className="flex flex-wrap items-center gap-1 text-xs text-muted">
          {crumbs.map((c, i) => (
            <li key={i} className="flex items-center gap-1">
              {i > 0 && <ChevronRight size={12} aria-hidden />}
              {c.href ? <Link href={c.href} className="hover:text-fg hover:underline">{c.label}</Link> : <span aria-current="page" className="text-fg">{c.label}</span>}
            </li>
          ))}
        </ol>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-4xl">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[1.7rem]">{title}</h1>
          {description && <p className="mt-1.5 text-[0.95rem] text-muted">{description}</p>}
          {badges && <div className="mt-2 flex flex-wrap items-center gap-1.5">{badges}</div>}
        </div>
        {actions && <PageActions title={title} path={path} />}
      </div>
      {children}
    </div>
  );
}
