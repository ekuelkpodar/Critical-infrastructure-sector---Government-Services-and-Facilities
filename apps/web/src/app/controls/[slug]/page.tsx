import { Card, DefinitionList } from "@atlas/ui";
import { ContentDetailPage, detailMetadata } from "@/components/content";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P) { return detailMetadata("security_controls", (await params).slug); }
export default async function Page({ params }: P) {
  const { slug } = await params;
  return <ContentDetailPage table="security_controls" slug={slug} moduleHref="/controls" skip={["csf_function", "owner_role", "review_frequency", "relevant_services"]} order={["objective", "implementation_checklist", "evidence", "effectiveness_measure", "limitations", "linked_exercise"]} ordered={["implementation_checklist"]}
    aside={(d) => <Card><h2 className="mb-2 text-base font-semibold">At a glance</h2><DefinitionList items={[["Function", d.details.csf_function], ["Owner role", d.details.owner_role], ["Review", d.details.review_frequency]]} /></Card>} />;
}
