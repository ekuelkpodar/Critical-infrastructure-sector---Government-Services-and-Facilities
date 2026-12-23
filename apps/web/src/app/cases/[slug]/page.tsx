import Link from "next/link";
import { Badge, Callout, Card, DefinitionList, humanize } from "@atlas/ui";
import { ContentDetailPage, ExternalLinkRow, detailMetadata } from "@/components/content";

type P = { params: Promise<{ slug: string }> };
/** Dates are shown to the month: several sources give no exact day, so the record does not claim one. */
const month = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
export async function generateMetadata({ params }: P) { return detailMetadata("incidents", (await params).slug); }
export default async function Page({ params }: P) {
  const { slug } = await params;
  return <ContentDetailPage table="incidents" slug={slug} moduleHref="/cases" skip={["control"]} order={["confirmed_impact", "findings", "proposed_remedies", "verified_corrective_actions", "unknowns"]}
    notice={<Callout title="Read the date">This is what the source said when it was published. An old finding does not mean the problem still exists.</Callout>}
    before={(d) => (
      <Card><h2 className="mb-2 text-base font-semibold">Lessons</h2><ul className="space-y-2">{d.lessons.map((l: any) => <li key={l.lesson} className="text-[0.95rem]"><Badge tone={l.kind === "lesson" ? "accent" : "positive"}>{l.kind === "lesson" ? "Lesson" : "What to do"}</Badge> {l.lesson}</li>)}</ul>
        {d.details.control && <p className="mt-3 text-sm">Control to review: <Link className="link" href={`/controls/${d.details.control}`}>{humanize(d.details.control)}</Link></p>}</Card>)}
    aside={(d) => <Card><h2 className="mb-2 text-base font-semibold">Case record</h2><DefinitionList items={[["Published", d.date ? month(d.date) : "Not recorded"], ["Kind", d.incident_category], ["Status", d.investigation_status], ["Report", d.official_url ? <ExternalLinkRow key="u" href={d.official_url}>{new URL(d.official_url).hostname.replace("www.", "")}</ExternalLinkRow> : null]]} /></Card>} />;
}
