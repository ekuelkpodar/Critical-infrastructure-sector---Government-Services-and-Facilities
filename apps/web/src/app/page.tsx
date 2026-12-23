import Link from "next/link";
import { ArrowRight, Compass } from "lucide-react";
import type { Kpi } from "@atlas/types";
import { Callout, Card, buttonClass, formatPeriod, formatValue } from "@atlas/ui";
import { Icon } from "@/components/Icon";
import { api } from "@/lib/api";
import { EXTRA_LINKS, NAV } from "@/lib/nav";

const PATHS = [
  { title: "New to the sector?", body: "Start with what the chemical sector is and why it is critical infrastructure.", href: "/academy/introduction-to-critical-infrastructure", cta: "Take the first course" },
  { title: "Follow one molecule", body: "See how natural gas becomes ammonia, fertilizer and food.", href: "/graph?path=from-gas-to-food", cta: "Open the guided path" },
  { title: "See the numbers", body: "National statistics, each with its definition, year, source and limits.", href: "/overview", cta: "Open the dashboard" },
  { title: "Strengthen defenses", body: "Browse defensive controls by NIST CSF function, then self-assess privately.", href: "/cyber-defense", cta: "Open the defense center" },
];

export default async function Home() {
  const overview = await api<{ kpis: Kpi[]; coverage: any }>("/overview").catch(() => null);
  const pick = (id: string) => overview?.kpis.find((k) => k.id === id);
  const headline = ["ecn-estab-2022", "ecn-shipments-2022", "cbp-emp", "ecn-estab-growth"].map(pick).filter(Boolean) as Kpi[];
  return (
    <div className="space-y-8">
      <section className="rounded-xl bg-nav px-5 py-8 text-white sm:px-9 sm:py-11">
        <p className="text-xs font-semibold uppercase tracking-widest text-[#5fd3bd]">Applied Insight · Critical infrastructure sector 01 of 16</p>
        <h1 className="mt-2 max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl">Chemical Intelligence Atlas</h1>
        <p className="mt-3 max-w-2xl text-base text-nav-fg">Understanding, visualizing and protecting America’s chemical critical infrastructure — for students, researchers, professionals and the public.</p>
        <div className="mt-6 flex flex-wrap gap-2.5">
          <Link href="/overview" className="inline-flex items-center gap-1.5 rounded-md bg-[#1c7c6c] px-4 py-2 text-sm font-semibold text-white hover:bg-[#18695c]">Explore the national overview<ArrowRight size={15} aria-hidden /></Link>
          <Link href="/academy" className="inline-flex items-center gap-1.5 rounded-md border border-white/25 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">Start learning</Link>
          <Link href="/assistant" className="inline-flex items-center gap-1.5 rounded-md border border-white/25 px-4 py-2 text-sm font-semibold text-white hover:bg-white/10">Ask a question</Link>
        </div>
        {headline.length > 0 && (
          <dl className="mt-8 grid gap-x-8 gap-y-4 border-t border-white/15 pt-6 sm:grid-cols-2 lg:grid-cols-4">
            {headline.map((k) => (
              <div key={k.id}>
                <dt className="text-xs text-nav-muted">{k.label}</dt>
                <dd className="num mt-0.5 text-2xl font-semibold">{formatValue(k.observation.value, k.observation.unit)}</dd>
                <dd className="text-xs text-nav-muted">{formatPeriod(k.observation.period, k.observation.period_type)} · {k.observation.source.publisher}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {!overview && <Callout tone="caution" title="The data service is not running">Pages that show statistics need the API. Start it with <code>pnpm dev:api</code> and reload.</Callout>}

      <section aria-labelledby="paths">
        <h2 id="paths" className="mb-3 flex items-center gap-2 text-lg font-semibold"><Compass size={18} aria-hidden className="text-accent" />Where would you like to start?</h2>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {PATHS.map((p) => (
            <Card key={p.href} as="div" className="flex flex-col">
              <h3 className="font-semibold">{p.title}</h3>
              <p className="mt-1 text-sm text-muted">{p.body}</p>
              <Link href={p.href} className={`${buttonClass("secondary", "sm")} mt-auto self-start !mt-3`}>{p.cta}<ArrowRight size={13} aria-hidden /></Link>
            </Card>
          ))}
        </div>
      </section>

      <section aria-labelledby="modules">
        <h2 id="modules" className="mb-1 text-lg font-semibold">All 36 modules</h2>
        <p className="mb-4 text-sm text-muted">Grouped the same way as the navigation. Press <kbd className="rounded border border-line px-1 text-xs">Ctrl K</kbd> or <kbd className="rounded border border-line px-1 text-xs">/</kbd> to search everything.</p>
        <div className="space-y-6">
          {NAV.map((g) => (
            <div key={g.key}>
              <div className="mb-2 flex items-baseline gap-3">
                <h3 className="font-semibold"><Link href={`/browse/${g.key}`} className="hover:underline">{g.title}</Link></h3>
                <p className="text-sm text-muted">{g.blurb}</p>
              </div>
              <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {g.modules.map((m) => (
                  <li key={m.href}>
                    <Link href={m.href} className="group flex h-full items-start gap-3 rounded-lg border border-line bg-surface p-3 hover:border-accent">
                      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-accent-soft text-accent"><Icon name={m.icon} /></span>
                      <span className="min-w-0"><span className="block text-sm font-semibold group-hover:text-accent">{m.title}</span><span className="block text-xs text-muted">{m.purpose}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <h3 className="mb-2 font-semibold">Tools</h3>
            <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {EXTRA_LINKS.map((m) => (
                <li key={m.href}><Link href={m.href} className="group flex h-full items-start gap-3 rounded-lg border border-line bg-surface p-3 hover:border-accent">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-accent-soft text-accent"><Icon name={m.icon} /></span>
                  <span className="min-w-0"><span className="block text-sm font-semibold group-hover:text-accent">{m.title}</span><span className="block text-xs text-muted">{m.purpose}</span></span>
                </Link></li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <Callout title="How to read this Atlas">
        Statistics are public, aggregated and dated; each shows its source and limitations, and missing values are shown as missing rather than zero. Facility examples are generic types, simulations are fictional, and safety and security content is educational and defensive. See <Link className="link" href="/data">Data and methodology</Link>.
      </Callout>
    </div>
  );
}
