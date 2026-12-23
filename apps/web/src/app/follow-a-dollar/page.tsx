import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading, SyntheticBadge } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { DollarJourney } from "./DollarJourney";

export const metadata: Metadata = { title: "Follow a public dollar", description: "A fictional grant ledger that shows why authority, obligations and outlays are stages and not separate amounts." };
export default function Page() {
  return <div><PageHeader title="Follow a public dollar" crumbs={crumbsFor("/follow-a-dollar")} badges={<SyntheticBadge label="Fictional grant" />} description="A program may spend up to $1,000,000. It promises some, then pays some. Add entries to the ledger and watch which balance moves." />
    <Suspense fallback={<Loading />}><DollarJourney /></Suspense></div>;
}
