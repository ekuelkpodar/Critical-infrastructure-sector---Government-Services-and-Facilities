import type { Metadata } from "next";
import { Badge } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";
import { SourceTable } from "./SourceTable";

export const metadata: Metadata = { title: "Sources", description: "Every publisher and document the Atlas cites, with links and terms of use." };
export default async function Page() {
  const d = await api<any>("/data/registry");
  return <div><PageHeader title="Sources" crumbs={crumbsFor("/sources")} badges={<Badge>{d.sources.length} sources</Badge>} description="Every publisher and document the Atlas cites. Citing a source does not mean its publisher has reviewed or approved the Atlas." /><SourceTable rows={d.sources} /></div>;
}
