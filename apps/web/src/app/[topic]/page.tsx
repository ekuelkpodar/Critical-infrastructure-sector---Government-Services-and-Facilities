import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import type { ContentList, ContentListItem } from "@atlas/types";
import { Card, Callout, Loading, SourceList, buttonClass } from "@atlas/ui";
import { Item, RelatedPanel, RecordMeta, getDetail, getList } from "@/components/content";
import { Calculators } from "@/components/Calculators";
import { ConceptCards } from "@/components/ConceptCards";
import { LabRunner } from "@/components/Lab";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { StatExplorer } from "@/components/StatExplorer";
import { AiReview, ControlPlanner, ResponsibilityFinder } from "@/components/topic-tools";
import { api } from "@/lib/api";

type P = { params: Promise<{ topic: string }> };
/** Concept definitions that live on each topic page. Links such as /records#recordclass-request-log land here. */
const KINDS: Record<string, string> = { jurisdictions: "unit,jurisdiction", roles: "role", workforce: "workforce", records: "recordclass", finance: "account", grants: "award", "digital-services": "tech", institutions: "program" };
const KIND_TITLE: Record<string, string> = { jurisdictions: "Kinds of government and jurisdiction", roles: "Roles", workforce: "Workforce roles", records: "Record types", finance: "Accounts", grants: "Award types", "digital-services": "Technology types", institutions: "Programs" };
type Stat = { domains?: string[]; metrics?: string[]; first: string };
const STATS: Record<string, Stat> = {
  jurisdictions: { domains: ["government"], first: "government-units" }, education: { domains: ["education"], first: "public-school-enrollment" }, elections: { domains: ["elections"], first: "election-registered-voters" }, heritage: { domains: ["heritage"], first: "park-recreation-visits" },
  ownership: { metrics: ["federal-building-area", "federal-owned-area-by-use"], first: "federal-owned-area-by-use" }, energy: { metrics: ["federal-owned-operating-cost-rate"], first: "federal-owned-operating-cost-rate" }, workforce: { domains: ["workforce"], first: "public-employment-fte" },
  finance: { domains: ["finance"], first: "state-local-expenditure" }, spending: { metrics: ["federal-outlays", "federal-receipts", "federal-award-obligations"], first: "federal-outlays" }, procurement: { metrics: ["federal-award-obligations"], first: "federal-award-obligations" }, grants: { metrics: ["federal-award-obligations"], first: "federal-award-obligations" },
};
const CALCS: Record<string, string[]> = { workforce: ["fte-per-1000"], energy: ["energy-use-intensity"], "service-performance": ["backlog", "completion-times", "combined-rate", "cost-per-completion"], procurement: ["cost-per-completion"], ownership: ["energy-use-intensity"] };
const LABS: Record<string, string> = { records: "records-processing", operations: "service-backlog", accessibility: "accessible-channels", maintenance: "preventive-maintenance", continuity: "accessible-channels", education: "learning-continuity", ecosystem: "service-network" };
const JOURNEY: Record<string, [string, string]> = { records: ["/follow-a-request", "Follow a public records request"], spending: ["/follow-a-dollar", "Follow a public dollar"], grants: ["/follow-a-dollar?steps=subaward", "See a subaward in the ledger"], finance: ["/follow-a-dollar", "Follow a public dollar"], continuity: ["/scenario-comparison", "Compare two continuity plans"], ecosystem: ["/dependencies", "Explore the other 15 sectors"] };
/** Pages whose main task is the practice checklist. */
const PLAN = new Set(["data-governance", "privacy", "identity", "cloud", "building-technology", "physical-safety", "digital-services", "maintenance", "accessibility", "continuity", "ownership", "operations"]);

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { topic } = await params;
  const d = /^[a-z-]+$/.test(topic) ? await getDetail("topics", topic).catch(() => null) : null;
  return d ? { title: d.name, description: d.summary ?? undefined } : { title: "Not found" };
}

async function responsibility() {
  const g = await api<any>("/graph?rels=AUTHORIZES,FUNDS,ADMINISTERS,DELIVERS&limit=1500");
  const n = new Map<string, any>(g.nodes.map((x: any) => [x.key, x]));
  return g.edges.filter((e: any) => n.has(e.source) && n.has(e.target)).map((e: any) => ({ rel: e.rel, source: n.get(e.source), target: n.get(e.target) }));
}

export default async function TopicPage({ params }: P) {
  const { topic } = await params;
  const d = /^[a-z-]+$/.test(topic) ? await getDetail("topics", topic) : null;
  if (!d || d.route !== `/${topic}`) notFound();
  const empty: ContentList = { type: "", label: "", count: 0, categories: [], items: [] };
  const [concepts, controls, edges] = await Promise.all([
    KINDS[topic] ? getList("concepts", `?kind=${KINDS[topic]}`) : empty, PLAN.has(topic) ? getList("security_controls", `?topic=${topic}`) : empty,
    ["jurisdictions", "institutions", "roles"].includes(topic) ? responsibility() : null,
  ]);
  const x = d.details as Record<string, string[]> & { technical_notes: string; exclusions: string };
  const official = !/^Editorial/.test(d.official_status as string);
  const stat = STATS[topic]; const j = JOURNEY[topic];
  const wait = (n: ReactNode) => <Suspense fallback={<Loading />}>{n}</Suspense>;
  return (
    <article className="space-y-8">
      <PageHeader title={d.name} description={d.summary} crumbs={crumbsFor(`/${topic}`)} badges={<RecordMeta d={d} />} />
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <section><h2 className="text-lg font-semibold">What to know</h2><ul className="mt-2 max-w-[75ch] space-y-3">{x.what_to_know.map((t) => <li key={t}><Item x={t} /></li>)}</ul></section>
          <section><h2 className="text-lg font-semibold">Easy to confuse</h2><ul className="mt-2 max-w-[75ch] list-disc space-y-1 pl-5">{x.common_confusions.map((t) => <li key={t}>{t}</li>)}</ul></section>
        </div>
        <aside className="space-y-4">
          <Card><h2 className="font-semibold">Questions to ask</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{x.key_questions.map((t) => <li key={t}>{t}</li>)}</ul>{j && <Link href={j[0]} className={`${buttonClass("primary", "sm")} mt-4`}>{j[1]}</Link>}</Card>
          <Card><h2 className="font-semibold">{official ? "Official status" : "About this page"}</h2><p className="mt-1 text-sm">{official ? (d.official_status as string) : "This page groups related subjects for easier reading. It is not an official part of the sector."}</p></Card>
        </aside>
      </div>
      {topic === "elections" && <Callout tone="caution" title="Totals only">This page shows statewide administration totals. It has no voter lookup, polling-place list, live results or system details.</Callout>}
      {topic === "responsible-ai" && <AiReview />}
      {edges && <ResponsibilityFinder edges={edges} />}
      {stat && <section aria-labelledby="stats"><h2 id="stats" className="mb-3 text-lg font-semibold">Look at the figures</h2>{wait(<StatExplorer domains={stat.domains ?? []} metrics={stat.metrics} defaultMetric={stat.first} />)}</section>}
      {CALCS[topic] && <section aria-labelledby="calc"><h2 id="calc" className="mb-3 text-lg font-semibold">Work it out</h2><Calculators only={CALCS[topic]} /></section>}
      {LABS[topic] && <section aria-labelledby="lab"><h2 id="lab" className="mb-3 text-lg font-semibold">Try the teaching model</h2>{wait(<LabRunner slug={LABS[topic]} embedded />)}</section>}
      {controls.items.length > 0 && <ControlPlanner controls={controls.items} topic={d.name} />}
      {concepts.items.length > 0 && <section aria-labelledby="defs"><h2 id="defs" className="mb-3 text-lg font-semibold">{KIND_TITLE[topic]}</h2><ConceptCards items={concepts.items as ContentListItem[]} /></section>}
      <RelatedPanel related={d.related} title="Related records" graphKey={d.key} />
      <div className="grid gap-5 md:grid-cols-2">
        <details className="rounded-lg border border-line bg-surface p-4 text-sm"><summary className="cursor-pointer font-semibold text-accent">Technical notes</summary><p className="mt-2">{x.technical_notes}</p><p className="mt-2 text-muted">Left out on purpose: {x.exclusions}</p></details>
        <Card><SourceList sources={d.sources} /></Card>
      </div>
    </article>
  );
}
