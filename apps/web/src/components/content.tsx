import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight, ExternalLink } from "lucide-react";
import type { ContentDetail, ContentList, RelatedEntity } from "@atlas/types";
import { Badge, Card, ClassificationBadge, SourceList, humanize } from "@atlas/ui";
import { api, apiOrNull } from "@/lib/api";
import { PageHeader, crumbsFor } from "./PageHeader";

export const getList = (table: string, qs = "") => api<ContentList>(`/content/${table}${qs}`);
export const getDetail = (table: string, slug: string) => apiOrNull<ContentDetail & Record<string, any>>(`/content/${table}/${slug}`);

export async function detailMetadata(table: string, slug: string): Promise<Metadata> {
  const d = await getDetail(table, slug).catch(() => null);
  if (!d) return { title: "Not found" };
  return { title: d.name, description: d.summary ?? undefined, openGraph: { title: d.name, description: d.summary ?? undefined, type: "article" } };
}

const REL_LABEL: Record<string, [string, string]> = {
  MITIGATED_BY: ["Mitigated by", "Helps mitigate"], PROTECTED_BY: ["Protected by", "Protects"], GUIDED_BY: ["Guided by", "Guides"], REGULATED_BY: ["Addressed by", "Addresses"],
  BELONGS_TO: ["Part of", "Includes"], CLASSIFIED_AS: ["Classified as", "Includes"], USED_IN: ["Used in", "Uses"], SUPPLIES_CATEGORY: ["Supplies", "Supplied by"],
  DEPENDS_ON_CATEGORY: ["Depends on", "Supports"], RELATED_TO: ["Related", "Related"], REPORTED_BY: ["Reported by", "Reports"], DOCUMENTED_IN: ["Documented in", "Documents"],
};
const TYPE_PLURAL: Record<string, string> = {
  Chemical: "Chemicals", ChemicalFamily: "Chemical families", RawMaterial: "Raw materials", Technology: "Technologies", HazardCategory: "Threat categories", SecurityControl: "Security controls",
  SafetyControl: "Safety and preparedness topics", FacilityType: "Facility types", Regulation: "Regulations and programs", Standard: "Standards and guidance", Incident: "Incident case studies",
  Organization: "Organizations", LearningModule: "Courses and simulations", Industry: "Industries", IndustrySubsector: "Industry categories", CriticalInfrastructureSector: "Infrastructure sectors", Dataset: "Datasets",
};

/** Related records come from the knowledge graph, so every link resolves to a published record. */
export function RelatedPanel({ related, title = "Connected in the knowledge graph", graphKey }: { related: RelatedEntity[]; title?: string; graphKey?: string }) {
  const seen = new Set<string>();
  const items = related.filter((r) => r.route && !seen.has(r.key) && seen.add(r.key));
  if (!items.length) return null;
  const groups = new Map<string, RelatedEntity[]>();
  for (const r of items) groups.set(r.type, [...(groups.get(r.type) ?? []), r]);
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {graphKey && <Link href={`/graph?center=${encodeURIComponent(graphKey)}`} className="link no-print text-sm">Open in the knowledge graph</Link>}
      </div>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {[...groups.entries()].map(([type, rs]) => (
          <div key={type}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{TYPE_PLURAL[type] ?? type}</h3>
            <ul className="mt-1 text-sm">
              {rs.slice(0, 12).map((r) => (
                <li key={r.key}><Link href={r.route!} className="link">{r.label}</Link>{r.rel !== "RELATED_TO" && <span className="text-xs text-muted"> · {(REL_LABEL[r.rel] ?? [humanize(r.rel.toLowerCase()), humanize(r.rel.toLowerCase())])[r.direction === "out" ? 0 : 1].toLowerCase()}</span>}</li>
              ))}
              {rs.length > 12 && <li className="text-xs text-muted">and {rs.length - 12} more</li>}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  );
}

const HIDDEN = new Set(["csf_function", "threats_addressed", "layer", "industries", "safety_links", "sections", "further_reading", "disclaimer", "scale", "domains"]);

export function Prose({ text }: { text: string }) { return <p className="max-w-[75ch] text-[0.95rem] leading-relaxed">{text}</p>; }

/** Render a record's structured `details` as headed sections. Lists stay lists; nothing is invented or reordered. */
export function DetailSections({ details, skip = [], order = [] }: { details: Record<string, unknown>; skip?: string[]; order?: string[] }) {
  const keys = [...order.filter((k) => k in details), ...Object.keys(details).filter((k) => !order.includes(k))].filter((k) => !HIDDEN.has(k) && !skip.includes(k));
  const sections = (details.sections as string[] | undefined) ?? [];
  return (
    <div className="space-y-5">
      {keys.map((k) => {
        const v = details[k];
        if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return null;
        return (
          <section key={k}>
            <h2 className="mb-1.5 text-base font-semibold">{humanize(k)}</h2>
            {typeof v === "string" ? <Prose text={v} />
              : Array.isArray(v) ? <ul className="max-w-[75ch] list-disc space-y-1 pl-5 text-[0.95rem]">{v.map((x, i) => <li key={i}>{typeof x === "string" ? x : JSON.stringify(x)}</li>)}</ul>
              : <p className="text-sm text-muted">{String(v)}</p>}
          </section>
        );
      })}
      {sections.map((s, i) => { const [h, ...rest] = s.split(" :: "); return <section key={`s${i}`}><h2 className="mb-1.5 text-base font-semibold">{h}</h2><Prose text={rest.join(" :: ")} /></section>; })}
    </div>
  );
}

export function RecordMeta({ d }: { d: ContentDetail }) {
  return <>{d.category && <Badge>{d.category}</Badge>}<ClassificationBadge value={d.classification} />{d.last_verified && <Badge tone="positive">Last verified {d.last_verified}</Badge>}</>;
}

export function ExternalLinkRow({ href, children }: { href: string; children: ReactNode }) {
  return <a className="link inline-flex items-center gap-1 text-sm" href={href} target="_blank" rel="noreferrer noopener">{children}<ExternalLink size={12} aria-hidden /></a>;
}

/** Generic record page used by most library modules. */
export async function ContentDetailPage({ table, slug, moduleHref, aside, before, after, skip, order, notice }: {
  table: string; slug: string; moduleHref: string; aside?: (d: any) => ReactNode; before?: (d: any) => ReactNode; after?: (d: any) => ReactNode; skip?: string[]; order?: string[]; notice?: ReactNode;
}) {
  const d = await getDetail(table, slug);
  if (!d) notFound();
  return (
    <article>
      <PageHeader title={d.name} description={d.summary} crumbs={crumbsFor(moduleHref, d.name)} badges={<RecordMeta d={d} />} />
      {notice && <div className="mb-4">{notice}</div>}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-5">
          {before?.(d)}
          <Card><DetailSections details={d.details} skip={skip} order={order} /></Card>
          {after?.(d)}
          <RelatedPanel related={d.related} graphKey={d.key} />
        </div>
        <aside className="space-y-4">
          {aside?.(d)}
          <Card><SourceList sources={d.sources} /><p className="mt-3 text-xs text-muted">Educational summary written for the Atlas. Check the cited sources for authoritative detail.</p></Card>
        </aside>
      </div>
    </article>
  );
}

export function LinkCard({ href, title, children, meta, icon }: { href: string; title: string; children?: ReactNode; meta?: ReactNode; icon?: ReactNode }) {
  return (
    <Link href={href} className="group flex h-full flex-col rounded-lg border border-line bg-surface p-4 transition-colors hover:border-accent">
      <span className="flex items-start gap-2.5">
        {icon && <span className="mt-0.5 shrink-0 text-accent">{icon}</span>}
        <span className="min-w-0 font-semibold text-fg group-hover:text-accent">{title}</span>
        <ArrowRight size={14} aria-hidden className="ml-auto mt-1 shrink-0 text-muted opacity-0 transition-opacity group-hover:opacity-100" />
      </span>
      {children && <span className="mt-1.5 line-clamp-3 text-sm text-muted">{children}</span>}
      {meta && <span className="mt-auto flex flex-wrap gap-1.5 pt-3">{meta}</span>}
    </Link>
  );
}
