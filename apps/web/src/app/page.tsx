import Link from "next/link";
import { Suspense } from "react";
import type { Kpi } from "@atlas/types";
import { Badge, Callout, Loading, StatCard, SyntheticBadge } from "@atlas/ui";
import { Icon } from "@/components/Icon";
import { ServiceJourney } from "@/components/ServiceJourney";
import { AtlasExplorer } from "./atlas/AtlasExplorer";
import { api } from "@/lib/api";
import { NAV } from "@/lib/nav";

const ACTIONS = [["/follow-a-request", "Follow a request", "file"], ["/atlas", "Explore the atlas", "map"], ["/scenario-comparison", "Compare continuity plans", "scale"]];

export default async function Home() {
  const o = await api<{ sector: any; kpis: Kpi[]; kpi_note: string }>("/overview").catch(() => null);
  return (
    <div className="space-y-10">
      <section className="rounded-xl bg-nav px-5 py-8 text-white sm:px-9 sm:py-10">
        <p className="text-sm text-[#e5b95c]">Government Services and Facilities Intelligence Atlas</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">How does a public service reach you?</h1>
        <p className="mt-3 max-w-2xl text-base text-nav-fg">A law creates a duty, an organization takes it on, people do the work, and a building or a website carries it to you. This atlas shows each part and where the numbers come from.</p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          {ACTIONS.map(([href, label, icon], i) => <Link key={href} href={href} className={`inline-flex items-center gap-2 rounded-md px-4 py-2 text-sm font-semibold ${i === 0 ? "bg-[#e5b95c] text-[#10241f] hover:bg-[#f0c976]" : "border border-white/30 text-white hover:bg-white/10"}`}><Icon name={icon} />{label}</Link>)}
        </div>
      </section>
      {!o && <Callout tone="caution" title="The data service is not running">Pages with records need the API. Start it with <code>pnpm dev:api</code> and reload.</Callout>}

      <section aria-labelledby="journey">
        <div className="mb-3 flex flex-wrap items-center gap-2"><h2 id="journey" className="text-xl font-semibold">One request, six parts</h2><SyntheticBadge label="Fictional county" /></div>
        <ServiceJourney />
      </section>

      {o && (
        <section aria-labelledby="kpis">
          <h2 id="kpis" className="text-xl font-semibold">The sector in six separate counts</h2>
          <p className="mb-3 mt-1 max-w-[75ch] text-sm text-muted">{o.kpi_note}</p>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{o.kpis.map((k) => <StatCard key={k.id} kpi={k} />)}</div>
        </section>
      )}

      <section aria-labelledby="map-h">
        <h2 id="map-h" className="text-xl font-semibold">From the nation to your state</h2>
        <p className="mb-3 mt-1 max-w-[75ch] text-sm text-muted">Select a state on the map or in the table. Only state and territory totals are used. No building is ever shown.</p>
        <Suspense fallback={<Loading label="Loading map" />}><AtlasExplorer compact /></Suspense>
      </section>

      {o && (
        <section aria-labelledby="plain" className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div><h2 id="plain" className="text-xl font-semibold">In plain language</h2><p className="mt-2 max-w-[70ch]">{o.sector.description}</p>
            <p className="mt-3 text-sm">Read next: <Link className="link" href="/ecosystem">the sector ecosystem</Link>, <Link className="link" href="/education">education</Link>, <Link className="link" href="/elections">elections</Link> or <Link className="link" href="/heritage">heritage</Link>.</p></div>
          <details className="self-start rounded-lg border border-line bg-surface p-4 text-sm"><summary className="cursor-pointer text-base font-semibold text-accent">Technical methodology</summary>
            <ul className="mt-3 list-disc space-y-1.5 pl-5">
              <li>Sector 11 in this Atlas. {o.sector.srma}.</li>
              <li>Statistics come from official files, kept as dated editions with checksums. They were checked by software, not by a person.</li>
              <li>Missing, not reported and suppressed values are stored as different states and never as zero.</li>
              <li>Fiscal, calendar, school and election years are not mixed in a comparison.</li>
              <li>Simulated examples use fictional places and are labelled wherever they appear.</li>
            </ul>
            <p className="mt-3"><Link className="link" href="/methodology">Read the full methodology</Link></p></details>
        </section>
      )}

      <section aria-labelledby="all">
        <h2 id="all" className="mb-4 text-xl font-semibold">Everything in the Atlas</h2>
        <div className="grid gap-x-8 gap-y-7 md:grid-cols-2 xl:grid-cols-3">
          {NAV.map((g) => (
            <div key={g.key} id={g.key} className="scroll-mt-20"><h3 className="font-semibold">{g.title}</h3><p className="mb-1.5 text-sm text-muted">{g.blurb}</p>
              <ul className="text-sm">{g.modules.map((m) => <li key={m.href}><Link href={m.href} className="group flex min-h-7 items-center gap-2 rounded hover:text-accent"><Icon name={m.icon} size={16} className="shrink-0 text-accent" /><span className="group-hover:underline">{m.title}</span></Link></li>)}</ul></div>
          ))}
        </div>
        <p className="mt-6 text-xs text-muted"><Badge>Independent</Badge> Published by Applied Insight as an educational resource. No agency has approved or endorsed it.</p>
      </section>
    </div>
  );
}
