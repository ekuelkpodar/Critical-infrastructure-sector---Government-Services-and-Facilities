import type { Metadata } from "next";
import { ConceptCards } from "@/components/ConceptCards";
import { Library } from "@/components/Library";
import { getList } from "@/components/content";

export const metadata: Metadata = { title: "Service catalog", description: "Thirty general profiles of public services, each with roles, steps, channels, accommodations, measures and continuity options." };
export default async function Page() {
  const channels = await getList("concepts", "?kind=channel");
  return <Library href="/service-catalog" table="services" noun="service profiles" title="Service catalog" description="What each service does, who runs it, how people reach it and what happens when a channel closes. Profiles are general and describe no single place."
    after={<section aria-labelledby="ch" className="pt-3"><h2 id="ch" className="mb-3 text-lg font-semibold">Ways to reach a service</h2><ConceptCards items={channels.items} /></section>} />;
}
