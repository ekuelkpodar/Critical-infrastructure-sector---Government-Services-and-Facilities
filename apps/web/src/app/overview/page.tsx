import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import type { Kpi, ObservationRow } from "@atlas/types";
import { Card, CardTitle, Loading, SourceList, StatCard } from "@atlas/ui";
import { PageHeader, crumbsFor } from "@/components/PageHeader";
import { StatExplorer } from "@/components/StatExplorer";
import { BarChart } from "@/components/charts";
import { api } from "@/lib/api";

export const metadata: Metadata = { title: "National overview", description: "Governments, workforce, spending, students, federal space and park visits: six counts that measure different things." };
const TYPES = ["county", "municipal", "township", "school-district", "special-district"];
export default async function Page() {
  const [o, units, area] = await Promise.all([api<any>("/overview"), api<{ rows: ObservationRow[] }>("/observations?metric=government-units&region=US&period=2022"), api<{ rows: ObservationRow[] }>("/observations?metric=federal-owned-operating-cost-rate&region=US&period=2025")]);
  const u = TYPES.map((t) => units.rows.find((r) => r.entity_key === `government:${t}`)).filter(Boolean) as ObservationRow[];
  const special = u.find((r) => r.entity_key.endsWith("special-district")), school = u.find((r) => r.entity_key.endsWith("school-district"));
  const cost = area.rows.filter((r) => ["office", "courthouse", "museum", "school", "warehouses", "laboratories"].includes(r.entity_key.split(":")[1]) && r.value !== null).sort((a, b) => b.value! - a.value!);
  return (
    <div className="space-y-8">
      <PageHeader title="National overview" crumbs={crumbsFor("/overview")} description={o.sector.description} />
      <section aria-label="Key figures"><p className="mb-3 max-w-[75ch] text-sm text-muted">{o.kpi_note}</p><div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{(o.kpis as Kpi[]).map((k) => <StatCard key={k.id} kpi={k} />)}</div></section>
      <div className="grid gap-5 xl:grid-cols-2">
        {u.length > 0 && <Card><CardTitle sub="Local governments by type, 2022">Who are the local governments?</CardTitle>
          {special && school && <p className="mb-3 text-sm font-medium">Special districts ({special.value!.toLocaleString()}) outnumber school districts ({school.value!.toLocaleString()}). Many serve one purpose, such as fire protection or water.</p>}
          <BarChart title="Local governments by type, 2022" unit="governments" horizontal labels categories={u.map((r) => r.entity_label!)} series={[{ name: "Governments", data: u.map((r) => r.value) }]} source="U.S. Census Bureau, Census of Governments 2022" />
          <p className="mt-2 text-xs text-muted">Tribal governments are sovereign and are not part of this count. <Link className="link" href="/jurisdictions">How governments differ</Link></p></Card>}
        {cost.length > 0 && <Card><CardTitle sub="Annual operating cost per square foot, federally owned buildings, fiscal year 2025">What does it cost to run a building?</CardTitle>
          <p className="mb-3 text-sm font-medium">Among these six uses, {cost[0].entity_label!.toLowerCase()} space costs the most to operate per square foot (${cost[0].value!.toFixed(2)}). Different uses need different equipment and hours.</p>
          <BarChart title="Operating cost per square foot by building use" unit="USD" horizontal labels categories={cost.map((r) => r.entity_label!)} series={[{ name: "USD per square foot", data: cost.map((r) => r.value) }]} source="GSA, Federal Real Property summary FY2025" />
          <p className="mt-2 text-xs text-muted">National totals only. This is not a comparison of agencies. <Link className="link" href="/ownership">Ownership and occupancy</Link></p></Card>}
      </div>
      <section aria-labelledby="try"><h2 id="try" className="mb-3 text-xl font-semibold">Look up a figure</h2>
        <Suspense fallback={<Loading />}><StatExplorer domains={["government", "workforce", "finance", "education", "elections", "heritage", "property", "spending"]} defaultMetric="government-units" /></Suspense></section>
      <Card><SourceList title="How the sector is defined" sources={o.sector.sources} /><p className="mt-2 text-sm text-muted">{o.sector.srma}.</p></Card>
    </div>
  );
}
