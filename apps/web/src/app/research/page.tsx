import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Callout, Card, SourceList } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";
import { ResearchList } from "./ResearchList";

export const metadata: Metadata = { title: "Research library", description: "Scholarly work on public services, records, digital government, facilities and continuity, with links to each publication." };
export default async function Page() {
  const d = await api<any>("/research?limit=200");
  return (
    <div className="space-y-5">
      <PageHeader title="Research library" crumbs={crumbsFor("/research?limit=200")} badges={<><Badge>{d.count} publications</Badge>{d.retrieved_at && <Badge tone="accent">Retrieved {d.retrieved_at}</Badge>}</>}
        description="A starting point for reading, from an open scholarly index. Follow a link to read the work itself. Official statistics, audits and guidance are kept apart from this list." />
      <Callout title="How this list is built">{d.note} Citation counts reflect the index on the retrieval date. The Atlas has not evaluated these papers, and a few may be only loosely related to the theme.</Callout>
      {d.count === 0 ? <Card><p className="text-sm text-muted">No publications are loaded. Run <code>atlas ingest openalex</code> to retrieve them.</p></Card> : <ResearchList items={d.items} themes={d.themes} />}
      <Card><h2 className="font-semibold">Evidence that is not scholarly research</h2><ul className="mt-2 list-disc space-y-1 pl-5 text-sm"><li><Link className="link" href="/datasets">Official statistics</Link>, with editions and checksums</li><li><Link className="link" href="/cases">Audits and reviews</Link>, as case studies</li><li><Link className="link" href="/regulations">Laws, standards and guidance</Link>, with legal status</li></ul></Card>
      <Card><SourceList sources={d.sources} /></Card>
    </div>
  );
}
