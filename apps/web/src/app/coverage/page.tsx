import type { Metadata } from "next";
import Link from "next/link";
import { Badge, Card, CardTitle, suppressionLabel } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Coverage", description: "Which places and periods each measure covers, what is missing and why." };
const span = (p: string[]) => (p.length > 1 ? `${p[0]} to ${p[p.length - 1]}` : p[0] ?? "None");
export default async function Page() {
  const d = await api<any>("/coverage");
  return (
    <div className="space-y-5"><PageHeader title="Coverage" crumbs={crumbsFor("/coverage")} description={`What each measure covers, and what the Atlas could not include. ${d.geography}`} />
      <Card><CardTitle sub="These subjects have no figure in the Atlas. No estimate is made.">Not available</CardTitle><ul className="divide-y divide-line">{d.unavailable.map((x: any) => <li key={x.label} className="py-2.5 text-sm"><p className="font-medium">{x.label}</p><p className="text-muted">{x.reason}</p></li>)}</ul></Card>
      <Card><CardTitle sub="A missing value is never shown as zero.">Coverage by measure</CardTitle><div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm"><caption className="sr-only">Coverage by measure</caption><thead><tr className="border-b border-line text-left text-xs text-muted">{["Measure", "Counts", "Places", "Periods", "Published", "Missing"].map((h) => <th key={h} scope="col" className="py-1.5 pr-3">{h}</th>)}</tr></thead>
        <tbody>{d.measures.map((x: any) => { const miss = Object.entries(x.statuses).filter(([k]) => k !== "none"); return <tr key={x.metric} className="border-b border-line align-top"><th scope="row" className="py-1.5 pr-3 text-left font-medium"><Link className="link" href={`/atlas?metric=${x.metric}`}>{x.name}</Link></th><td className="py-1.5 pr-3">{x.universe}</td><td className="py-1.5 pr-3">{x.levels.join(", ")}</td><td className="num whitespace-nowrap py-1.5 pr-3">{span(x.periods)}</td><td className="num py-1.5 pr-3">{(x.statuses.none ?? 0).toLocaleString("en-US")}</td><td className="py-1.5">{miss.length ? miss.map(([k, n]) => <span key={k} className="block"><span className="num">{String(n)}</span> {suppressionLabel(k as any).toLowerCase()}</span>) : "None"}</td></tr>; })}</tbody></table></div></Card>
      <Card><CardTitle>Reasons a value can be missing</CardTitle><ul className="flex flex-wrap gap-2">{d.missing_statuses.map((x: string) => <li key={x}><Badge>{suppressionLabel(x as any)}</Badge></li>)}</ul></Card></div>
  );
}
