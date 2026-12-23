import type { Metadata } from "next";
import { Badge } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { getList } from "@/components/content";
import { GlossaryList } from "./GlossaryList";

export const metadata: Metadata = { title: "Glossary", description: "Plain definitions for public service terms, each with what it is often confused with." };
export default async function Page() {
  const list = await getList("glossary_terms");
  return <div><PageHeader title="Glossary" crumbs={crumbsFor("/glossary")} badges={<Badge>{list.count} terms</Badge>} description="Plain definitions, an example, and the term people most often mix each one up with." /><GlossaryList items={list.items} /></div>;
}
