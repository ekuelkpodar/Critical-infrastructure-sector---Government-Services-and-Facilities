import type { Metadata } from "next";
import { Callout } from "@atlas/ui";
import { Library } from "@/components/Library";

export const metadata: Metadata = { title: "Laws and guidance", description: "Laws, rules, policy, standards and guidance for public services, with legal status, jurisdiction and official links." };
export default function Page() {
  return <Library href="/regulations" table="regulatory_documents" noun="documents" title="Laws and guidance" facets={[{ key: "doc_type", label: "Type" }, { key: "category", label: "Subject" }]} metaKeys={[{ key: "jurisdiction", tone: "neutral" }]}
    description="What each document is, who issued it, whom it covers and whom it does not. Status was checked on the date shown in each record."
    notice={<Callout tone="caution" title="Not legal advice">Rules differ by government. The federal Freedom of Information Act, for example, does not apply to states, counties, cities or Tribal nations. Read the official text and ask counsel.</Callout>} />;
}
