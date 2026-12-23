import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, SyntheticBadge } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { RequestJourney } from "./RequestJourney";

export const metadata: Metadata = { title: "Follow a public records request", description: "Step through a fictional records request: three parallel searches, seven unique documents and one response." };
export default function Page() {
  return <div><PageHeader title="Follow a public records request" crumbs={crumbsFor("/follow-a-request")} badges={<SyntheticBadge label="Fictional: Cedar County" />} description="Someone asks Cedar County for its published budget summary. Step through the work, then change a search and see whether the answer comes sooner." />
    <Suspense fallback={<Loading />}><RequestJourney /></Suspense></div>;
}
