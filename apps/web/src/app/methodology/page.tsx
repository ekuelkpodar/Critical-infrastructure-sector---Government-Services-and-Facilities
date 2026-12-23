import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Card } from "@atlas/ui";
import { Calculators } from "@/components/Calculators";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "Methodology", description: "How figures are collected, checked, compared and withheld, with the calculators the Atlas uses." };
const S = ({ id, title, children }: { id: string; title: string; children: ReactNode }) => <Card id={id}><h2 className="text-lg font-semibold">{title}</h2><div className="mt-2 max-w-[75ch] space-y-2 text-[0.95rem]">{children}</div></Card>;
export default async function Page() {
  const [r, st] = await Promise.all([api<any>("/data/registry"), api<any>("/status")]);
  return (
    <div className="space-y-5"><PageHeader title="Methodology" crumbs={crumbsFor("/methodology")} description="Where figures come from, how they are checked, when a comparison is refused and what is never published." />
      <S id="pipeline" title="From source file to page"><p>Figures come from files that official publishers release. Each import follows these steps:</p><ol className="list-decimal pl-5">{r.pipeline.map((x: string) => <li key={x}>{x}</li>)}</ol><p>A failed import changes nothing: the last good edition stays in place.</p></S>
      <S id="review" title="Review state"><p>{st.message}</p><p>A record moves through these states: {r.workflow.join(", ")}. “Pending editorial review” means software has checked structure, links and totals. It does not mean that a person agreed with the text.</p><p>“Sources opened” gives the date the cited page was opened to check the record. When it is missing, the source is listed as a reference only.</p></S>
      <S id="comparison" title="When two figures can be compared"><ul className="list-disc space-y-1 pl-5"><li>They must use the same unit and measure the same thing for the same kind of place.</li><li>Fiscal, calendar, school and election years are not mixed.</li><li>State government is not the same as all governments in a state.</li><li>Full-time equivalents and headcount are different measures.</li><li>Editions are not mixed, because newer editions can revise older years.</li></ul><p><Link className="link" href="/comparison">Test two figures</Link></p></S>
      <S id="missing" title="Missing values"><p>Not reported, not applicable, not available, withheld by the source, withheld by the Atlas and unreliable are six different states. None is shown as zero, and gaps are never filled in without saying so.</p><p><Link className="link" href="/coverage">See coverage</Link></p></S>
      <S id="disclosure" title="What is never published"><p>The finest geography is the {r.disclosure.finest_geography}. A cell with fewer than {r.disclosure.min_cell_size} contributors is withheld.</p><p>The Atlas does not hold individual records, building locations, floor plans, security arrangements, staff lists, voter records, polling-place addresses or live conditions. It does not rank agencies or places by exposure.</p></S>
      <S id="privacy" title="Your privacy"><p>Reading needs no account. Saved pages, learning progress and guest assessments stay in your browser. Guest answers are sent for scoring and are not stored.</p><p>An account stores your email address, an optional display name, a salted password hash, and the assessments, collections and learning progress you choose to save. You can delete all of it on the <Link className="link" href="/account">account page</Link>. Assessments are visible only to their owner.</p></S>
      <section id="calculators" aria-labelledby="calc-h"><h2 id="calc-h" className="mb-3 text-lg font-semibold">Calculators</h2><Calculators /></section>
      <S id="limits" title="Limits of the whole Atlas"><p>Spending, staffing and speed alone do not measure quality. General profiles describe common patterns and may not match a particular government. Laws and policies change after the date shown. Nothing here is legal advice.</p></S>
    </div>
  );
}
