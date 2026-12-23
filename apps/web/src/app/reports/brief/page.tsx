import type { Metadata } from "next";
import Link from "next/link";
import type { ObservationRow } from "@atlas/types";
import { formatPeriod, formatValue, suppressionLabel } from "@atlas/ui";
import { PageHeader } from "@/components/PageHeader";
import { api } from "@/lib/api";
import { parseKey, readBrief } from "@/lib/briefs";

type P = { searchParams: Promise<{ question?: string; place?: string; figures?: string }> };
export async function generateMetadata({ searchParams }: P): Promise<Metadata> { return { title: readBrief(await searchParams).question.question, description: "A short brief with figures, scope, method and caveats." }; }

export default async function Page({ searchParams }: P) {
  const b = readBrief(await searchParams);
  const keys = b.figures.map((n) => parseKey(b.question.metrics[n - 1])!);
  const [metrics, places, st, ...obs] = await Promise.all([api<any>("/metrics"), api<{ rows: ObservationRow[] }>("/observations?metric=resident-population&period=2025"), api<any>("/status"),
    ...keys.map((k) => api<{ rows: ObservationRow[]; provenance: Record<string, any> }>(`/observations?metric=${k.metric}&entity=${encodeURIComponent(k.entity)}&region=${b.place}&period=${k.period}`))]);
  const place = places.rows.find((r) => r.region === b.place)?.region_name ?? b.place;
  const rows = keys.map((k, i) => ({ k, o: obs[i].rows[0] as ObservationRow | undefined, m: metrics.metrics.find((m: any) => m.slug === k.metric), prov: (Object.values(obs[i].provenance)[0] ?? null) as any }));
  const editions = [...new Map(rows.filter((r) => r.prov).map((r) => [r.prov.dataset.slug, r.prov])).values()];
  const fte = rows.find((r) => r.k.metric === "public-employment-fte")?.o?.value, pop = rows.find((r) => r.k.metric === "resident-population")?.o?.value;
  return (
    <article className="max-w-4xl space-y-6">
      <PageHeader title={b.question.question} crumbs={[{ href: "/", label: "Home" }, { href: "/reports", label: "Reports and briefs" }, { label: "Brief" }]} description={`${place}. Published figures from official sources.`} />
      <section aria-labelledby="fig"><h2 id="fig" className="mb-2 text-lg font-semibold">Figures</h2>
        <table className="w-full text-sm"><caption className="sr-only">Selected figures</caption><thead><tr className="border-b border-line text-left text-xs text-muted"><th scope="col" className="py-1.5 pr-3">Figure</th><th scope="col" className="pr-3">Period</th><th scope="col" className="text-right">Value</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={`${r.k.metric}${r.k.entity}`} className="border-b border-line align-top"><th scope="row" className="py-2.5 pr-3 text-left font-normal"><span className="font-medium">{r.o?.entity_label && r.o.entity_label !== r.m?.name ? `${r.m?.name}: ${r.o.entity_label}` : r.m?.name}</span><span className="block text-xs text-muted">Counts: {r.m?.universe}</span></th><td className="py-2.5 pr-3">{formatPeriod(r.k.period)}</td><td className="num py-2.5 text-right text-lg font-semibold">{!r.o ? <span className="text-sm font-normal">Not published for {place}</span> : r.o.value === null ? <span className="text-sm font-normal">{suppressionLabel(r.o.suppression_status)}</span> : formatValue(r.o.value, r.o.unit)}<span className="block text-xs font-normal text-muted">{r.o?.value != null && r.o.unit !== "USD" ? r.o.unit : ""}</span></td></tr>)}</tbody></table></section>
      {b.question.formula && fte != null && pop ? <section><h2 className="text-lg font-semibold">Formula</h2><p>{b.question.formula} = <span className="num font-semibold">{((1000 * fte) / pop).toLocaleString("en-US", { maximumFractionDigits: 1 })}</span></p></section> : <section><h2 className="text-lg font-semibold">Formula</h2><p>None. Each figure is shown as published, without a calculation.</p></section>}
      <section><h2 className="text-lg font-semibold">Scope</h2><p>{place}. No figure below state or territory level is used.</p></section>
      <section><h2 className="text-lg font-semibold">Method</h2><ul className="mt-1 list-disc space-y-1 pl-5 text-sm">{editions.map((p) => <li key={p.dataset.slug}><span className="font-medium">{p.dataset.name}.</span> {p.dataset.methodology}</li>)}</ul></section>
      <section><h2 className="text-lg font-semibold">Read with care</h2><ul className="mt-1 list-disc space-y-1 pl-5"><li>{b.question.caveat}</li>{[...new Set(rows.map((r) => r.m?.limitations).filter(Boolean))].map((x: any) => <li key={x}>{x}</li>)}</ul></section>
      <section><h2 className="text-lg font-semibold">Evidence</h2><ul className="mt-1 space-y-1 text-sm">{editions.map((p) => <li key={p.dataset.slug}><a className="link" href={p.source.url} target="_blank" rel="noreferrer noopener">{p.source.name}</a>, {p.source.publisher}. Edition {p.version.label}, retrieved {p.version.retrieved_at}.</li>)}</ul></section>
      <footer className="border-t border-line pt-3 text-sm text-muted"><p>Published {new Date().toISOString().slice(0, 10)} by Applied Insight, an independent educational publisher. Not a government publication. {st.editorial_preview ? st.message : ""}</p><p className="no-print mt-2"><Link className="link" href="/reports">Build another brief</Link></p></footer>
    </article>
  );
}
