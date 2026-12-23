import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Loading } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { AtlasExplorer } from "./AtlasExplorer";

export const metadata: Metadata = { title: "Geographic atlas", description: "State and territory statistics on government units, workforce, finance, schools, election administration and federal property, on a map and in a table." };

export default function Page() {
  return (
    <div>
      <PageHeader title="Geographic atlas" crumbs={crumbsFor("/atlas")} badges={<><Badge tone="accent">State and territory level only</Badge><Badge>Aggregated public statistics</Badge></>}
        description="Switch the measure, category and year, then select a place. The map shows published totals only: no buildings, sites or security information." />
      <Suspense fallback={<Loading label="Loading map" />}><AtlasExplorer /></Suspense>
    </div>
  );
}
