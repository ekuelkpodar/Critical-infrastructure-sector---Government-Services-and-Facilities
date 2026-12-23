import type { Metadata } from "next";
import { Suspense } from "react";
import { Loading } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { BriefBuilder } from "./BriefBuilder";
import { Reports } from "./Reports";

export const metadata: Metadata = { title: "Reports and briefs", description: "Build a one-page brief with figures, scope, method and caveats, or print the pages you saved." };
export default function Page() {
  return <div className="space-y-8"><PageHeader title="Reports and briefs" crumbs={crumbsFor("/reports")} actions={false} description="Answer one question with a few sourced figures, then print it or share the link. No account is needed." />
    <Suspense fallback={<Loading />}><BriefBuilder /></Suspense>
    <section aria-labelledby="saved"><h2 id="saved" className="mb-3 text-xl font-semibold">Saved pages</h2><Reports /></section></div>;
}
