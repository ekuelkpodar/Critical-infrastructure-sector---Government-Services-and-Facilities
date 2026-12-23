import type { Metadata } from "next";
import { Badge } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { Assessment } from "./Assessment";

export const metadata: Metadata = { title: "Private self-assessment", description: "A private learning tool for discussing everyday practices in thirteen areas.", robots: { index: false, follow: false } };
export default function Page() {
  return (
    <div>
      <PageHeader title="Private self-assessment" crumbs={crumbsFor("/assessment")} actions={false}
        badges={<><Badge tone="caution">Private to you</Badge><Badge>Educational, not a certification</Badge></>}
        description="Answer up to four questions in each of thirteen areas. You get a private profile and a 30, 90 and 365 day plan. Nothing is published or ranked." />
      <Assessment />
    </div>
  );
}
