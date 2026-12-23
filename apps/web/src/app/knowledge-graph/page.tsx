import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Loading } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { GraphExplorer } from "./GraphExplorer";

export const metadata: Metadata = { title: "Knowledge graph", description: "A sourced graph of public services, roles, places, records, rules and lessons." };
export default function Page() {
  return <div><PageHeader title="Knowledge graph" crumbs={crumbsFor("/knowledge-graph")} badges={<><Badge>Public records only</Badge><Badge tone="accent">Every link has evidence</Badge></>} description="Choose a record to see what it connects to and the evidence for each link. The graph holds general categories, never a named site." />
    <Suspense fallback={<Loading />}><GraphExplorer /></Suspense></div>;
}
