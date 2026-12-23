"use client";
import Link from "next/link";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Loading, Select, humanize } from "@atlas/ui";
import { downloadBlob, toCsv } from "@atlas/visualizations";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";

const usd = (c: number) => (c / 100).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: c % 100 ? 2 : 0 });
const VIEWS = [["grantor", "Grantor"], ["recipient", "Recipient"], ["service", "End service"]] as const;
const COLORS = ["var(--series-1)", "var(--series-2)", "var(--missing)"];
const HELP: Record<string, string> = { payment: "Pays $80,000 more. The unpaid balance falls and obligations stay the same.", subaward: "Passes $100,000 to another organization. No new federal dollars appear.", deobligation: "Releases a promise that is no longer needed.", adjustment: "Corrects an earlier payment with a signed entry. The old entry stays in the history.", next_year_payment: "Pays an earlier promise in the next fiscal year." };

export function DollarJourney() {
  const [s, set] = useUrlState({ steps: "", fy: "", view: "grantor" });
  const { data: d, error, reload } = useApi<any>(`/journeys/dollar?steps=${encodeURIComponent(s.steps)}${/^20\d\d$/.test(s.fy) ? `&fiscal_year=${s.fy}` : ""}`);
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!d) return <Loading label="Loading the ledger" />;
  const on = new Set(s.steps.split(",").filter(Boolean));
  const toggle = (id: string) => { const next = new Set(on); if (next.has(id)) next.delete(id); else next.add(id); set({ steps: d.available_steps.map((x: any) => x.id).filter((x: string) => next.has(x)).join(",") }); };
  const total = d.diagram?.reduce((a: number, x: any) => a + x.cents, 0) || 1;
  const exportCsv = () => downloadBlob("simulated-ledger.csv", new Blob([toCsv(["SIMULATED DATA entry", "type", "fiscal_year", "day", "amount_usd", "memo", "corrects"], d.audit.map((x: any) => [x.entry_id, x.entry_type, x.fiscal_year, x.day, x.amount_cents / 100, x.memo, x.corrects]))], { type: "text/csv" }));
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card aria-live="polite">
          <CardTitle sub={s.fy ? `Entries recorded in fiscal year ${s.fy} only` : "All fiscal years in the example"}>Where the money stands</CardTitle>
          {d.reconciles && d.diagram?.length ? <>
            <div className="flex h-12 w-full gap-0.5 overflow-hidden rounded-md" role="img" aria-label={d.diagram.map((x: any) => `${x.label}: ${usd(x.cents)}`).join(". ")}>{d.diagram.map((x: any, i: number) => x.cents > 0 && <div key={x.label} style={{ width: `${(100 * x.cents) / total}%`, background: COLORS[i] }} title={`${x.label}: ${usd(x.cents)}`} />)}</div>
            <dl className="mt-3 grid gap-2 sm:grid-cols-3">{d.diagram.map((x: any, i: number) => <div key={x.label}><dt className="flex items-center gap-1.5 text-sm text-muted"><span aria-hidden className="h-3 w-3 rounded-sm" style={{ background: COLORS[i] }} />{x.label}</dt><dd className="num text-xl font-semibold">{usd(x.cents)}</dd></div>)}</dl>
            <p className="mt-2 text-xs text-muted">The three parts add up to the {usd(d.authority_cents)} of authority.</p>
          </> : <p className="rounded-md bg-caution-soft p-3 text-sm">No balance picture is shown because this selection does not add up to one year&apos;s authority. A payment in one fiscal year can settle a promise made in an earlier one.</p>}
          <dl className="mt-4 grid gap-x-6 gap-y-2 border-t border-line pt-4 text-sm sm:grid-cols-2">
            {([["Budget authority: the limit", usd(d.authority_cents)], ["Obligations: promised", `${usd(d.obligations_cents)}${d.percent_obligated != null ? ` (${d.percent_obligated}% of authority)` : ""}`], ["Outlays: paid", `${usd(d.outlays_cents)}${d.percent_paid_of_authority != null ? ` (${d.percent_paid_of_authority}% of authority)` : ""}`], ["Paid, as a share of promised", d.percent_paid_of_obligations != null ? `${d.percent_paid_of_obligations}%` : "Undefined"], ["Passed to a subrecipient", usd(d.subawards_cents)]] as const).map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="num text-right font-medium">{v}</dd></div>)}
          </dl>
        </Card>
        <Card className="no-print"><CardTitle action={<Button size="sm" onClick={() => set({ steps: "", fy: "", view: "" })}>Reset</Button>}>Add ledger entries</CardTitle>
          <ul className="space-y-2.5">{d.available_steps.map((x: any) => <li key={x.id}><label className="flex items-start gap-2.5 text-sm"><input type="checkbox" className="mt-1" checked={on.has(x.id)} onChange={() => toggle(x.id)} /><span><span className="font-medium">{x.memo}</span> <span className="num text-muted">{usd(x.amount_cents)}, FY{x.fiscal_year}</span><span className="block text-xs text-muted">{HELP[x.id]}</span></span></label></li>)}</ul>
          <Select className="mt-4" label="Fiscal year" value={s.fy} onChange={(v) => set({ fy: v })} options={[{ value: "", label: "All years" }, ...d.fiscal_years.map((y: number) => ({ value: String(y), label: `FY${y}` }))]} /></Card>
      </div>
      <Card><CardTitle>Three points of view</CardTitle>
        <div role="group" aria-label="Point of view" className="flex flex-wrap gap-1.5">{VIEWS.map(([k, l]) => <Button key={k} size="sm" variant={s.view === k ? "primary" : "secondary"} aria-pressed={s.view === k} onClick={() => set({ view: k })}>{l}</Button>)}</div>
        <p className="mt-3 max-w-[70ch]">{d.views[s.view] ?? d.views.grantor}</p></Card>
      <Card><CardTitle sub="Entries are added, never overwritten." action={<Button size="sm" onClick={exportCsv}>CSV</Button>}>Audit history</CardTitle>
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><caption className="sr-only">Ledger entries with balances after each one</caption><thead><tr className="border-b border-line text-left text-xs text-muted">{["Entry", "Year", "Amount", "Obligated after", "Paid after"].map((h, i) => <th key={h} scope="col" className={`py-1.5 pr-3 ${i > 1 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>{d.audit.map((x: any) => <tr key={x.entry_id} className="border-b border-line"><th scope="row" className="py-1.5 pr-3 text-left font-normal">{x.memo} <Badge>{humanize(x.entry_type)}</Badge>{x.corrects && <span className="block text-xs text-muted">Corrects {x.corrects.replace("synthetic:", "")}</span>}</th><td className="num">{x.fiscal_year}</td><td className="num pr-3 text-right">{x.amount}</td><td className="num pr-3 text-right">{usd(x.after.obligations)}</td><td className="num pr-3 text-right">{usd(x.after.outlays)}</td></tr>)}</tbody></table></div></Card>
      <div className="grid gap-5 md:grid-cols-2">
        <Callout tone="caution" title="Read these numbers with care"><ul className="list-disc space-y-1 pl-4">{d.warnings.map((w: string) => <li key={w}>{w}</li>)}</ul></Callout>
        <Callout tone="synthetic" title="A simplified ledger">{d.notice} Real accounts carry balances across years and keep award records, account records, transfers and recipient reports apart. <Link className="link" href="/spending">See real federal totals</Link></Callout>
      </div>
    </div>
  );
}
