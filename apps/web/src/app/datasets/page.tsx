import type { Metadata } from "next";
import { Badge, Callout, Card } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Datasets", description: "Each dataset edition with its retrieval date, row count, checksum, method and limits." };
export default async function Page() {
  const d = await api<any>("/data/registry");
  return (
    <div className="space-y-5"><PageHeader title="Datasets" crumbs={crumbsFor("/datasets")} badges={<Badge>{d.datasets.length} datasets</Badge>} description="Each edition keeps its retrieval date, row count and checksum, so a figure can be traced to the exact file it came from." />
      <Callout tone="caution" title="Checked by software, not yet by a person">“Pending editorial review” means the import passed its checks for layout, totals and missing values. No person has signed it off.</Callout>
      <ul className="space-y-4">{d.datasets.map((x: any) => <li key={x.slug} id={x.slug}><Card as="div"><h2 className="text-base font-semibold">{x.name}</h2><p className="mt-1 max-w-[75ch] text-sm">{x.description}</p>
        {x.versions.length === 0 ? <p className="mt-2 text-sm text-muted">No edition is loaded.</p> : <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><caption className="sr-only">Editions of {x.name}</caption><thead><tr className="border-b border-line text-left text-xs text-muted"><th scope="col" className="py-1 pr-3">Edition</th><th scope="col" className="pr-3">Retrieved</th><th scope="col" className="pr-3">Rows</th><th scope="col" className="pr-3">State</th><th scope="col">SHA-256</th></tr></thead>
          <tbody>{x.versions.map((v: any) => <tr key={v.id} className="border-b border-line"><th scope="row" className="py-1.5 pr-3 text-left font-medium">{v.label}</th><td className="num pr-3">{v.retrieved_at}</td><td className="num pr-3">{v.row_count?.toLocaleString("en-US")}</td><td className="pr-3">{v.status === "validated" ? "Pending editorial review" : v.status}</td><td className="font-mono text-xs"><abbr title={v.checksum} className="no-underline">{v.checksum?.slice(0, 12)}…</abbr></td></tr>)}</tbody></table></div>}
        <details className="mt-3 text-sm"><summary className="cursor-pointer font-medium text-accent">Method, coverage and limits</summary><p className="mt-2"><span className="font-medium">Method. </span>{x.methodology}</p><p className="mt-1"><span className="font-medium">Coverage. </span>{x.coverage}</p><p className="mt-1"><span className="font-medium">Limits. </span>{x.limitations}</p><p className="mt-1"><span className="font-medium">Updated. </span>{x.update_frequency}</p>
          {x.versions[0]?.source_urls?.length > 0 && <ul className="mt-2 space-y-0.5 text-xs">{x.versions[0].source_urls.map((u: string) => <li key={u}><a className="link break-all" href={u} target="_blank" rel="noreferrer noopener">{u}</a></li>)}</ul>}</details></Card></li>)}</ul></div>
  );
}
