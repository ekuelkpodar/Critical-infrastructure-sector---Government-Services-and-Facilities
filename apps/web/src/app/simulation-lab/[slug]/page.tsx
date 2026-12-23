import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import type { SimulationModel } from "@atlas/types";
import { Loading, SyntheticBadge } from "@atlas/ui";
import { LabRunner } from "@/components/Lab";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { api } from "@/lib/api";

type P = { params: Promise<{ slug: string }> };
const get = async (slug: string) => (await api<{ models: SimulationModel[] }>("/simulations")).models.find((m) => m.slug === slug);
export async function generateMetadata({ params }: P): Promise<Metadata> { const m = await get((await params).slug).catch(() => null); return m ? { title: m.name, description: m.summary } : { title: "Not found" }; }
export default async function Page({ params }: P) {
  const m = await get((await params).slug);
  if (!m) notFound();
  return <div><PageHeader title={m.name} crumbs={crumbsFor("/simulation-lab", m.name)} badges={<SyntheticBadge label="Simulated data" />} description={m.summary} /><Suspense fallback={<Loading />}><LabRunner slug={m.slug} /></Suspense></div>;
}
