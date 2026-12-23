import type { Metadata } from "next";
import { Library } from "@/components/Library";

export const metadata: Metadata = { title: "Facility archetypes", description: "Twenty-four generic kinds of public place, with the services they support and their upkeep." };
export default function Page() {
  return <Library href="/archetypes" table="archetypes" noun="facility archetypes" title="Facility archetypes" description="Generic kinds of place that public services use. They are teaching models: no real site, layout or equipment position is described." />;
}
