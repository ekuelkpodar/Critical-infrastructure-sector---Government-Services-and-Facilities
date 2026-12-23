import type { Metadata } from "next";
import { Library } from "@/components/Library";

export const metadata: Metadata = { title: "Case studies", description: "Public audits and reviews of government services, separating confirmed impact, proposed fixes, completed fixes and unknowns." };
export default function Page() {
  return <Library href="/cases" table="incidents" noun="case studies" title="Case studies" metaKeys={[{ key: "incident_category", tone: "neutral" }]} description="Lessons from published audits and reviews. Each case keeps what was confirmed apart from what was proposed, what was fixed and what is still unknown." />;
}
