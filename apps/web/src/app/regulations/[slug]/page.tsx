import { Callout, Card, DefinitionList } from "@atlas/ui";
import { ContentDetailPage, ExternalLinkRow, detailMetadata } from "@/components/content";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P) { return detailMetadata("regulatory_documents", (await params).slug); }
export default async function Page({ params }: P) {
  const { slug } = await params;
  return <ContentDetailPage table="regulatory_documents" slug={slug} moduleHref="/regulations" order={["scope", "applicability", "relevant_controls"]}
    notice={<Callout tone="caution" title="Not legal advice">An educational summary. Requirements change and depend on your circumstances: read the official text and consult qualified counsel. Completing anything in this Atlas does not establish legal compliance.</Callout>}
    before={(d) => (
      <Card className={/NOT CURRENTLY ENFORCEABLE|lapsed|expired/i.test(d.legal_status ?? "") ? "!border-danger" : undefined}>
        <h2 className="text-base font-semibold">Current legal status</h2>
        <p className="mt-1 max-w-[80ch] text-[0.95rem]">{d.legal_status ?? "Status not recorded."}</p>
        <p className="mt-2 text-xs text-muted">Status last verified {d.last_verified ?? "— not yet verified"}. Confirm against the official source before relying on it.</p>
      </Card>
    )}
    after={(d) => d.versions?.length ? (
      <Card>
        <h2 className="mb-2 text-base font-semibold">Version history</h2>
        <ol className="space-y-2 border-l border-line pl-4 text-sm">{d.versions.map((v: any, i: number) => <li key={i}><p className="font-medium">{v.label}{v.date ? <span className="ml-2 font-normal text-muted">{v.date}</span> : null}</p>{v.change_summary && <p className="text-muted">{v.change_summary}</p>}</li>)}</ol>
      </Card>
    ) : null}
    aside={(d) => (
      <Card>
        <h2 className="mb-2 text-base font-semibold">Document record</h2>
        <DefinitionList items={[["Issuing authority", d.issuing_authority], ["Jurisdiction", d.jurisdiction], ["Type", String(d.doc_type ?? "").replace(/_/g, " ")], ["First published", d.publication_date], ["Latest revision", d.revision_date], ["Effective", d.effective_date],
          ["Official source", d.official_url ? <ExternalLinkRow href={d.official_url}>{new URL(d.official_url).hostname.replace("www.", "")}</ExternalLinkRow> : null]]} />
        <p className="mt-3 text-xs text-muted">Standards are summarised, not reproduced; obtain the full text from the publisher.</p>
      </Card>
    )} />;
}
