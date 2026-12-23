import { Callout, Card, DefinitionList } from "@atlas/ui";
import { ContentDetailPage, ExternalLinkRow, detailMetadata } from "@/components/content";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P) { return detailMetadata("regulatory_documents", (await params).slug); }
export default async function Page({ params }: P) {
  const { slug } = await params;
  return <ContentDetailPage table="regulatory_documents" slug={slug} moduleHref="/regulations" skip={["relevant_controls"]} order={["scope", "applicability", "does_not_apply_to"]}
    notice={<Callout tone="caution" title="Not legal advice">Requirements change and depend on your situation. Read the official text and consult counsel.</Callout>}
    before={(d) => <Card><h2 className="text-base font-semibold">Legal status</h2><p className="mt-1 max-w-[75ch] text-[0.95rem]">{d.legal_status ?? "Not recorded."}</p><p className="mt-2 text-xs text-muted">{d.last_verified ? `Checked against the official source on ${d.last_verified}.` : "Not yet checked against the official source."} Status may have changed since.</p></Card>}
    after={(d) => d.versions?.length ? <Card><h2 className="mb-2 text-base font-semibold">Versions</h2><ol className="space-y-2 border-l border-line pl-4 text-sm">{d.versions.map((v: any) => <li key={v.label}><p className="font-medium">{v.label}{v.date ? <span className="ml-2 font-normal text-muted">{v.date}</span> : null}</p>{v.change_summary && <p className="text-muted">{v.change_summary}</p>}</li>)}</ol></Card> : null}
    aside={(d) => <Card><h2 className="mb-2 text-base font-semibold">Document record</h2><DefinitionList items={[["Issued by", d.issuing_authority], ["Jurisdiction", d.jurisdiction], ["Type", String(d.doc_type ?? "").replace(/_/g, " ")], ["Published", d.publication_date], ["Revised", d.revision_date], ["Effective", d.effective_date], ["Official text", d.official_url ? <ExternalLinkRow key="u" href={d.official_url}>{new URL(d.official_url).hostname.replace("www.", "")}</ExternalLinkRow> : null]]} /></Card>} />;
}
