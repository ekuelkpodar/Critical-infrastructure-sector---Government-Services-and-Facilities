import { Callout } from "@atlas/ui";
import { LayerModel } from "@/components/LayerModel";
import { ContentDetailPage, detailMetadata } from "@/components/content";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P) { return detailMetadata("services", (await params).slug); }
export default async function Page({ params }: P) {
  const { slug } = await params;
  return <ContentDetailPage table="services" slug={slug} moduleHref="/service-catalog" ordered={["lifecycle"]} order={["definition", "served_population", "lifecycle", "responsible_roles", "ownership_and_operation", "channels", "accommodations", "inputs", "outputs", "funding", "privacy_responsibilities", "common_measures", "continuity_options", "limitations"]}
    notice={<Callout title="General profile">This describes a common pattern. It does not describe how any particular government works.</Callout>}
    before={(d) => d.layers ? <LayerModel name={d.name} layers={d.layers} channels={d.details.channels} /> : null} />;
}
