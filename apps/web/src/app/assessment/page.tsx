import type { Metadata } from "next";
import { Badge } from "@atlas/ui";
import { PageHeader } from "@/components/PageHeader";
import { Assessment } from "./Assessment";

export const metadata: Metadata = { title: "Security Maturity Self-Assessment", description: "A private, voluntary self-assessment of security and resilience practices across thirteen domains.", robots: { index: false, follow: false } };
export default function Page() {
  return (
    <div>
      <PageHeader title="Security Maturity Self-Assessment" crumbs={[{ href: "/", label: "Home" }, { href: "/browse/security", label: "Security and Safety" }, { label: "Self-Assessment" }]} actions={false}
        badges={<><Badge tone="caution">Private to you</Badge><Badge>Educational, not a certification</Badge></>}
        description="Rate your organisation’s practices from 0 to 5 across thirteen domains and get a private profile, radar chart and improvement roadmap. Nothing is published, ranked or shared." />
      <Assessment />
    </div>
  );
}
