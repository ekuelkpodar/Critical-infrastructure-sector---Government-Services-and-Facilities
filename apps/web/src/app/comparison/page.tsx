import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Loading } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { Compare } from "./Compare";

export const metadata: Metadata = { title: "Comparison", description: "Put two published figures side by side and see whether they can be compared, with the reason when they cannot." };
export default function Page() {
  return <div><PageHeader title="Comparison" crumbs={crumbsFor("/comparison")} badges={<></>} description="Choose two figures. The Atlas shows a difference only when unit, place, period and coverage match, and says why when they do not." />
    <Suspense fallback={<Loading />}><Compare /></Suspense></div>;
}
