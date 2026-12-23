import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge, Loading } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { SectorMatrix } from "./SectorMatrix";

export const metadata: Metadata = { title: "Links to other sectors", description: "How government services exchange things with the other 15 critical infrastructure sectors, with direction, evidence and uncertainty." };
export default function Page() {
  return <div><PageHeader title="Links to other sectors" crumbs={crumbsFor("/dependencies")} badges={<><Badge>15 sectors</Badge></>} description="What government services give to and receive from each of the other 15 sectors. These are general categories, not real operating dependencies." />
    <Suspense fallback={<Loading />}><SectorMatrix /></Suspense></div>;
}
