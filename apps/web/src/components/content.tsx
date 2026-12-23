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
  AUTHORIZES: ["Authorizes", "Authorized by"], FUNDS: ["Funds", "Funded by"], ADMINISTERS: ["Administers", "Administered by"], DELIVERS: ["Delivers", "Delivered by"], SUPPORTS: ["Supports", "Supported by"],
  OCCUPIES_TYPE: ["Uses this kind of place", "Used by"], MAINTAINS: ["Maintains", "Maintained by"], RECORDS: ["Creates record", "Created by"], MEASURED_BY: ["Measured by", "Measures"], SUBJECT_TO: ["Subject to", "Applies to"],
  MITIGATED_BY: ["Risk reduced by", "Helps protect"], USES_CHANNEL: ["Reached through", "Channel for"], TEACHES: ["Covers", "Covered in"], PART_OF: ["Part of", "Includes"], RELATED_TO: ["Related", "Related"], EVIDENCED_BY: ["Evidence", "Evidence for"], EXCHANGES_WITH: ["Exchanges with", "Exchanges with"],
};
export const relLabel = (rel: string, dir: "in" | "out" = "out") => (REL_LABEL[rel] ?? [humanize(rel.toLowerCase()), humanize(rel.toLowerCase())])[dir === "out" ? 0 : 1];
const TYPE_PLURAL: Record<string, string> = {
  Topic: "Topics", Service: "Services", FacilityArchetype: "Kinds of place", GovernmentUnit: "Kinds of government", Jurisdiction: "Jurisdictions", AgencyRole: "Roles", DeliveryChannel: "Channels", WorkforceRole: "Workforce roles",
  RecordClass: "Record types", BudgetAccount: "Accounts", AwardCategory: "Award types", TechnologyClass: "Technology types", Program: "Programs", Control: "Controls", Statute: "Laws and rules", Guidance: "Guidance", CaseStudy: "Case studies", Lesson: "Courses and lessons", Scenario: "Labs", Dataset: "Datasets", Observation: "Measures", Sector: "Sectors",
};

/** Related records come from the knowledge graph, so every link resolves to a published record. */
export function RelatedPanel({ related, title = "Connected in the knowledge graph", graphKey }: { related: RelatedEntity[]; title?: string; graphKey?: string }) {
  const seen = new Set<string>();
  const items = related.filter((r) => r.route && r.type !== "Source" && !seen.has(r.key) && seen.add(r.key));
  if (!items.length) return null;
  const groups = new Map<string, RelatedEntity[]>();
  for (const r of items) groups.set(r.type, [...(groups.get(r.type) ?? []), r]);
  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {graphKey && <Link href={`/knowledge-graph?center=${encodeURIComponent(graphKey)}`} className="link no-print text-sm">Open in the knowledge graph</Link>}
      </div>
      <div className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
        {[...groups.entries()].map(([type, rs]) => (
          <div key={type}>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">{TYPE_PLURAL[type] ?? type}</h3>
            <ul className="mt-1 text-sm">
              {rs.slice(0, 12).map((r) => (
                <li key={r.key}><Link href={r.route!} className="link">{r.label}</Link>{r.rel !== "RELATED_TO" && <span className="text-xs text-muted"> · {relLabel(r.rel, r.direction).toLowerCase()}</span>}</li>
              ))}
              {rs.length > 12 && <li className="text-xs text-muted">and {rs.length - 12} more</li>}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  );
}

export function Prose({ text }: { text: string }) { return <p className="max-w-[75ch] text-[0.95rem] leading-relaxed">{text}</p>; }
/** "Heading :: text" items show the heading in bold. */
export function Item({ x }: { x: string }) { const [h, ...r] = x.split(" :: "); return r.length ? <><strong className="font-semibold">{h}. </strong>{r.join(" :: ")}</> : <>{x}</>; }

/** Render a record's structured `details` as headed sections. Lists stay lists; nothing is invented. */
export function DetailSections({ details, skip = [], order = [], ordered = [] }: { details: Record<string, unknown>; skip?: string[]; order?: string[]; ordered?: string[] }) {
  const keys = [...order.filter((k) => k in details), ...Object.keys(details).filter((k) => !order.includes(k))].filter((k) => !skip.includes(k));
  return (
    <div className="space-y-5">
      {keys.map((k) => {
        const v = details[k];
        if (v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length)) return null;
        const L = ordered.includes(k) ? "ol" : "ul";
        return (
          <section key={k}>
            <h2 className="mb-1.5 text-base font-semibold">{humanize(k)}</h2>
            {Array.isArray(v) ? <L className={`max-w-[75ch] space-y-1 pl-5 text-[0.95rem] ${L === "ol" ? "list-decimal" : "list-disc"}`}>{v.map((x, i) => <li key={i}><Item x={String(x)} /></li>)}</L> : <Prose text={String(v)} />}
          </section>
        );
      })}
    </div>
  );
}

export function ReviewBadge({ state }: { state?: string }) {
  return state === "published" || state === "approved" ? <Badge tone="positive">Editorially approved</Badge> : <Badge tone="caution" title="Checked by software for structure and sources. No person has completed editorial review.">Pending editorial review</Badge>;
}

export function RecordMeta({ d }: { d: ContentDetail }) {
  return <>{d.category && <Badge>{d.category}</Badge>}<ClassificationBadge value={d.classification} /><ReviewBadge state={d.review_state} />{d.last_verified && <Badge tone="accent">Sources opened {d.last_verified}</Badge>}</>;
}

export function ExternalLinkRow({ href, children }: { href: string; children: ReactNode }) {
  return <a className="link inline-flex items-center gap-1 text-sm" href={href} target="_blank" rel="noreferrer noopener">{children}<ExternalLink size={12} aria-hidden /></a>;
}

/** Generic record page used by most library modules. */
export async function ContentDetailPage({ table, slug, moduleHref, aside, before, after, skip, order, ordered, notice }: {
  table: string; slug: string; moduleHref: string; aside?: (d: any) => ReactNode; before?: (d: any) => ReactNode; after?: (d: any) => ReactNode; skip?: string[]; order?: string[]; ordered?: string[]; notice?: ReactNode;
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
          <Card><DetailSections details={d.details} skip={skip} order={order} ordered={ordered} /></Card>
          {after?.(d)}
          <RelatedPanel related={d.related} graphKey={d.key} />
        </div>
        <aside className="space-y-4">
          {aside?.(d)}
          <Card><SourceList sources={d.sources} /><p className="mt-3 text-xs text-muted">General educational summary. Check the cited sources before relying on it.{d.last_verified ? "" : " These links are references for further reading; the text has not yet been checked line by line against them."}</p></Card>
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
