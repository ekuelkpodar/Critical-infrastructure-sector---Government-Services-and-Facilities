"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Loading, cx } from "@atlas/ui";
import { useApi } from "@/lib/client";
import { useUrlState } from "@/lib/urlstate";

type Ev = { event_id: string; day: number; title: string; resident_text: string; administrator_text: string; records_created: string[]; quality_check: string; flow: string; role_category: string; status: string; correction_of: string | null; counters: Record<string, number>; changed: Record<string, number>; effective_time: string; recorded_time: string; timezone: string; sequence: number; evidence_version: string; parent_task: string | null; document_refs: string[]; unique_documents: number | null };
type Lane = { id: string; office: string; start: number; end: number; days: number; references: number; slack: number; critical: boolean };
type J = { notice: string; events: Ev[]; lanes: Lane[]; summary: Record<string, any>; explanation: string[]; params: { search_days: number[]; review_days: number } };
const BASE = { a: "2", b: "4", c: "3", review: "2", correction: "", view: "resident", step: "0" };
const COUNT: [string, string][] = [["requests", "Requests"], ["tasks_completed", "Searches finished"], ["references_returned", "References returned"], ["unique_documents", "Unique documents"], ["responses", "Responses"], ["closed_cases", "Closed cases"]];
const PRESETS: [string, Record<string, string>][] = [["Original", {}], ["Finance search one day faster", { a: "1" }], ["Clerk's search one day faster", { b: "3" }], ["Add a correction", { correction: "1" }]];

export function RequestJourney() {
  const [s, set] = useUrlState(BASE);
  const int = (v: string, d: number, lo = 1) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= 30 ? n : d; };
  const a = int(s.a, 2), b = int(s.b, 4), c = int(s.c, 3), review = int(s.review, 2, 0), correction = s.correction === "1";
  const cur = useApi<J>(`/journeys/records?search_a=${a}&search_b=${b}&search_c=${c}&review=${review}&correction=${correction}`);
  const base = useApi<J>("/journeys/records");
  const [play, setPlay] = useState(false);
  const n = cur.data?.events.length ?? 1;
  const step = Math.min(Math.max(0, Number.parseInt(s.step) || 0), n - 1);
  const go = (i: number) => set({ step: String(Math.min(Math.max(0, i), n - 1)) });
  useEffect(() => {
    if (!play) return;
    if (step >= n - 1) { setPlay(false); return; }
    const t = setTimeout(() => go(step + 1), 1600); return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [play, step, n]);
  if (cur.error) return <ErrorState message={cur.error} onRetry={cur.reload} />;
  if (!cur.data) return <Loading label="Loading the example" />;
  const d = cur.data, e = d.events[step], before = d.events[step - 1]?.counters ?? {}, admin = s.view === "administrator";
  const changed = a !== 2 || b !== 4 || c !== 3 || review !== 2 || correction;
  const slider = (key: "a" | "b" | "c" | "review", label: string, v: number, min = 1) => (
    <label className="block text-sm"><span className="flex justify-between"><span>{label}</span><span className="num font-medium">{v} {v === 1 ? "day" : "days"}</span></span><input type="range" className="mt-1 w-full accent-[var(--accent)]" min={min} max={10} value={v} onChange={(x) => set({ [key]: x.target.value, step: "0" })} /></label>);
  return (
    <div className="space-y-5">
      <Card className="no-print">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Playback">
          <Button variant="primary" onClick={() => { if (!play && step >= n - 1) go(0); setPlay(!play); }}>{play ? <Pause size={15} aria-hidden /> : <Play size={15} aria-hidden />}{play ? "Pause" : "Play"}</Button>
          <Button disabled={step === 0} onClick={() => { setPlay(false); go(step - 1); }}><SkipBack size={15} aria-hidden />Back</Button>
          <Button disabled={step === n - 1} onClick={() => { setPlay(false); go(step + 1); }}>Next<SkipForward size={15} aria-hidden /></Button>
          <Button onClick={() => { setPlay(false); set({ ...BASE, view: s.view }); }}><RotateCcw size={15} aria-hidden />Reset</Button>
          <label className="min-w-32 flex-1"><span className="sr-only">Step</span><input type="range" className="w-full accent-[var(--accent)]" min={0} max={n - 1} value={step} aria-valuetext={`Step ${step + 1} of ${n}: ${e.title}`} onChange={(x) => { setPlay(false); go(Number(x.target.value)); }} /></label>
          <div role="group" aria-label="Point of view" className="flex gap-1">{["resident", "administrator"].map((v) => <Button key={v} size="sm" variant={s.view === v ? "primary" : "secondary"} aria-pressed={s.view === v} onClick={() => set({ view: v })}>{v === "resident" ? "Resident" : "Administrator"}</Button>)}</div>
        </div>
      </Card>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card aria-live={play ? "off" : "polite"}>
          <p className="text-sm text-muted">Day {e.day} · step {step + 1} of {n}</p>
          <h2 className="mt-0.5 text-xl font-semibold">{e.title}</h2>
          <p className="mt-1 flex flex-wrap gap-1.5"><Badge tone="accent">{e.role_category}</Badge><Badge>{e.flow === "parallel" ? "Happens in parallel" : "One after another"}</Badge>{e.correction_of && <Badge tone="caution">Correction</Badge>}</p>
          <p className="mt-3 max-w-[65ch] text-[1.02rem]">{admin ? e.administrator_text : e.resident_text}</p>
          <dl className="mt-3 space-y-1 text-sm">{e.records_created.length > 0 && <div><dt className="inline font-medium">New record: </dt><dd className="inline">{e.records_created.join(", ")}</dd></div>}<div><dt className="inline font-medium">Check: </dt><dd className="inline">{e.quality_check}</dd></div></dl>
          {admin && <details className="mt-3 text-xs text-muted"><summary className="cursor-pointer font-medium text-accent">Event log entry</summary><dl className="mt-2 space-y-0.5 break-all">{([["Event ID", e.event_id], ["Task", e.parent_task], ["Status", e.status], ["Happened", `${e.effective_time} (${e.timezone})`], ["Recorded", e.recorded_time], ["Corrects", e.correction_of], ["References", e.document_refs.join(", ")], ["Evidence", e.evidence_version]] as const).filter(([, v]) => v).map(([k, v]) => <div key={k}><dt className="inline">{k}: </dt><dd className="inline font-mono">{v}</dd></div>)}</dl></details>}
        </Card>
        <Card><CardTitle sub="What each step adds. A request, a task, a document and a response are different things.">Running counts</CardTitle>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">{COUNT.map(([k, l]) => { const added = (e.counters[k] ?? 0) - (before[k] ?? 0); return <div key={k} className={cx("rounded-md border p-2.5", added ? "border-accent bg-accent-soft" : "border-line")}><dt className="text-xs text-muted">{l}</dt><dd className="num text-xl font-semibold">{e.counters[k] ?? 0}{added ? <span className="ml-1 text-sm text-accent">+{added}</span> : null}</dd></div>; })}</dl></Card>
      </div>
      <Card><CardTitle sub={`Shaded bars are searches. The line shows day ${e.day}.`}>Three searches at once</CardTitle><Timeline j={d} day={e.day} /></Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card className="no-print"><CardTitle sub="Only the longest search sets the pace.">Change the work</CardTitle>
          <div className="mb-4 flex flex-wrap gap-1.5">{PRESETS.map(([l, p]) => <Button key={l} size="sm" onClick={() => set({ ...BASE, view: s.view, ...p })}>{l}</Button>)}</div>
          <div className="space-y-3">{slider("a", "Finance office search", a)}{slider("b", "Clerk's office search", b)}{slider("c", "Records center search", c)}{slider("review", "Final review", review, 0)}
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={correction} onChange={(x) => set({ correction: x.target.checked ? "1" : "", step: "0" })} />Add a correction after delivery</label></div></Card>
        <Card aria-live="polite"><CardTitle>{changed ? "Compared with the original" : "Why day 7?"}</CardTitle>
          {base.data && <table className="w-full text-sm"><caption className="sr-only">Comparison with the original example</caption><thead><tr className="border-b border-line text-left text-xs text-muted"><th scope="col" className="py-1">Result</th><th scope="col">Original</th><th scope="col">Yours</th></tr></thead><tbody>
            {([["Delivery day", "delivery_day"], ["Elapsed search days", "elapsed_search_days"], ["Search effort (task-days)", "search_task_days"], ["References returned", "references_returned"], ["Unique documents", "unique_documents"], ["Corrections", "corrections"]] as const).map(([l, k]) => <tr key={k} className="border-b border-line"><th scope="row" className="py-1.5 text-left font-normal">{l}</th><td className="num">{base.data!.summary[k]}</td><td className={cx("num", base.data!.summary[k] !== d.summary[k] && "font-semibold text-accent")}>{d.summary[k]}</td></tr>)}</tbody></table>}
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">{d.explanation.map((x) => <li key={x}>{x}</li>)}</ul></Card>
      </div>
      <details className="rounded-lg border border-line bg-surface p-4"><summary className="cursor-pointer font-semibold text-accent">Full transcript ({n} steps)</summary>
        <ol className="mt-3 list-decimal space-y-2 pl-6 text-sm">{d.events.map((x, i) => <li key={x.event_id} aria-current={i === step ? "step" : undefined}><button type="button" className="link font-medium" onClick={() => { setPlay(false); go(i); }}>Day {x.day}: {x.title}</button> ({x.role_category}, {x.flow === "parallel" ? "in parallel" : "in sequence"}). {admin ? x.administrator_text : x.resident_text}</li>)}</ol></details>
      <Callout tone="synthetic" title="A teaching example">{d.notice} Days are simulation days, not legal deadlines. Deadlines depend on the law that applies. This page cannot file a request. <Link className="link" href="/service-catalog/public-records-request">Read the service profile</Link></Callout>
    </div>
  );
}

function Timeline({ j, day }: { j: J; day: number }) {
  return <><div className="hidden sm:block"><TimelineSvg j={j} day={day} /></div><div className="sm:hidden"><TimelineSvg j={j} day={day} narrow /></div></>;
}

/** The narrow drawing puts each office name above its bar, so a phone shows every day without scrolling. */
function TimelineSvg({ j, day, narrow }: { j: J; day: number; narrow?: boolean }) {
  const end = Math.max(j.summary.delivery_day, ...j.events.map((e) => e.day));
  const W = narrow ? 320 : 720, L = narrow ? 8 : 130, R = narrow ? 10 : 20, step = narrow ? 44 : 34, top = narrow ? 24 : 15;
  const x = (d: number) => L + ((W - L - R) * d) / end;
  const rs = Math.max(...j.lanes.map((l) => l.end)), every = end > 14 ? 2 : 1;
  const row = (i: number) => top + i * step, base = row(j.lanes.length) + 33;
  const name = (i: number, t: string) => <text x={narrow ? L : 0} y={narrow ? row(i) - 6 : row(i) + 15} fontSize="12" fill="var(--fg)" stroke={narrow ? "var(--surface)" : undefined} strokeWidth={narrow ? 4 : undefined} paintOrder="stroke">{t}</text>;
  return (
    <svg viewBox={`0 0 ${W} ${base + 30}`} className="w-full" role="img" aria-label={`${j.lanes.map((l) => `${l.office}: day ${l.start} to ${l.end}${l.critical ? ", sets the pace" : `, ${l.slack} days to spare`}`).join(". ")}. Review: day ${rs} to ${j.summary.delivery_day}. Delivery on day ${j.summary.delivery_day}.`}>
      {Array.from({ length: end + 1 }, (_, d) => d).filter((d) => d % every === 0).map((d) => <g key={d}><line x1={x(d)} x2={x(d)} y1="8" y2={base} stroke="var(--line)" /><text x={x(d)} y={base + 18} textAnchor="middle" fontSize="11" fill="var(--muted)">{d}</text></g>)}
      {!narrow && <text x="0" y={base + 18} fontSize="11" fill="var(--muted)">Day</text>}
      <line x1={x(day)} x2={x(day)} y1="4" y2={base + 2} stroke="var(--fg)" strokeWidth="2" />
      {j.lanes.map((l, i) => <g key={l.id}>{name(i, l.office)}<rect x={x(l.start)} y={row(i)} width={x(l.end) - x(l.start)} height="22" rx="4" fill={l.critical ? "var(--accent)" : "var(--surface-2)"} stroke="var(--accent)" />{x(l.end) - x(l.start) > 70 && <text x={x(l.start) + 7} y={row(i) + 15} fontSize="11" fill={l.critical ? "var(--accent-fg)" : "var(--fg)"}>{l.critical ? "Sets the pace" : `${l.slack} to spare`}</text>}</g>)}
      {name(j.lanes.length, "Review")}<rect x={x(rs)} y={row(j.lanes.length)} width={Math.max(2, x(j.summary.delivery_day) - x(rs))} height="22" rx="4" fill="var(--caution-soft)" stroke="var(--caution)" />
    </svg>
  );
}
