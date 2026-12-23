import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Loading } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { PlanCompare } from "./PlanCompare";

export const metadata: Metadata = { title: "Compare continuity plans", description: "Two fictional continuity plans tested against the same service interruption." };
export default function Page() {
  return <div><PageHeader title="Compare continuity plans" crumbs={crumbsFor("/scenario-comparison")} badges={<><Badge tone="synthetic">Simulated data</Badge></>} description="The same office loses a channel. Set up two plans and compare how much work waits and how long recovery takes." />
    <Suspense fallback={<Loading />}><PlanCompare /></Suspense></div>;
}
