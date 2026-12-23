import type { Metadata } from "next";
import Link from "next/link";
import { Card, SyntheticBadge } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";
import type { SimulationModel } from "@atlas/types";

export const metadata: Metadata = { title: "Simulation lab", description: "Seven small teaching models for public services, with stated assumptions, formulas and limits." };
export default async function Page() {
  const d = await api<{ models: SimulationModel[] }>("/simulations");
  return <div><PageHeader title="Simulation lab" crumbs={crumbsFor("/simulation-lab")} badges={<SyntheticBadge label="Simulated data only" />} description="Change one thing at a time and see what follows. Each model states its assumptions and limits. None of them describes a real office." />
    <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{d.models.map((m) => <li key={m.slug}><Link href={`/simulation-lab/${m.slug}`} className="group block h-full"><Card as="div" className="h-full group-hover:border-accent"><h2 className="font-semibold group-hover:text-accent">{m.name}</h2><p className="mt-1 text-sm">{m.details.question}</p><p className="mt-2 text-sm text-muted">{m.summary}</p></Card></Link></li>)}</ul></div>;
}
