import type { Metadata } from "next";
import { Badge, Callout, Card, SourceList } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";
import { ResearchList } from "./ResearchList";

export const metadata: Metadata = { title: "Research Intelligence", description: "Scholarly publications on chemical process safety, industrial cybersecurity, resilience, sustainability and manufacturing technology, indexed from OpenAlex." };
export default async function Page() {
  const d = await api<any>("/research");
  return (
    <div className="space-y-5">
      <PageHeader title="Research Intelligence" crumbs={crumbsFor("/research")} badges={<><Badge>{d.count} publications</Badge>{d.retrieved_at && <Badge tone="accent">Retrieved {d.retrieved_at}</Badge>}</>}
        description="A starting point into the research literature behind the topics in this Atlas. Records come from an open scholarly index; follow the links to read the work itself." />
      <Callout title="How this list is built">{d.note} Citation counts reflect the index on the retrieval date. The Atlas does not summarise or interpret these papers, and a few results may be only loosely related to the chemical sector.</Callout>
      {d.count === 0 ? <Card><p className="text-sm text-muted">No publications are loaded. Run <code>atlas ingest openalex</code> to retrieve them.</p></Card> : <ResearchList items={d.items} themes={d.themes} />}
      <Card><SourceList sources={d.sources} /></Card>
    </div>
  );
}
