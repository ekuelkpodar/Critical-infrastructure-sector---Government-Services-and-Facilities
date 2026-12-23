"use client";
import { useState } from "react";
import Link from "next/link";
import type { ContentListItem } from "@atlas/types";
import { Badge, Button, Card, CardTitle, Select } from "@atlas/ui";
import { useLocal } from "@/lib/client";

type Edge = { rel: string; source: { key: string; label: string; route: string | null }; target: { key: string; label: string; type: string; route: string | null } };
const VERBS: [string, string][] = [["AUTHORIZES", "Authorizes"], ["FUNDS", "Funds"], ["ADMINISTERS", "Runs"], ["DELIVERS", "Delivers"]];

/** Who authorizes, funds, runs and delivers a service or program. One organization can hold several roles. */
export function ResponsibilityFinder({ edges }: { edges: Edge[] }) {
  const targets = [...new Map(edges.map((e) => [e.target.key, e.target])).values()].sort((a, b) => a.label.localeCompare(b.label));
  const [a, setA] = useState(targets.find((t) => t.key === "program:grant-program")?.key ?? targets[0]?.key ?? "");
  const [b, setB] = useState(targets.find((t) => t.key !== a && t.type === "Service")?.key ?? targets[1]?.key ?? "");
  const cell = (t: string, rel: string) => { const s = edges.filter((e) => e.target.key === t && e.rel === rel); return s.length ? <ul>{s.map((e) => <li key={e.source.key}>{e.source.route ? <Link className="link" href={e.source.route}>{e.source.label}</Link> : e.source.label}</li>)}</ul> : <span className="text-muted">Not recorded</span>; };
  if (!targets.length) return null;
  const opts = targets.map((t) => ({ value: t.key, label: `${t.label} (${t.type.toLowerCase()})` }));
  const name = (k: string) => targets.find((t) => t.key === k)?.label;
  return (
    <Card>
      <CardTitle sub="Compare who authorizes, funds, runs and delivers. These are general patterns, not a statement about one place.">Who does what?</CardTitle>
      <div className="grid gap-3 sm:grid-cols-2"><Select label="First" value={a} onChange={setA} options={opts} /><Select label="Second" value={b} onChange={setB} options={opts} /></div>
      <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[460px] text-sm"><caption className="sr-only">Responsibilities</caption><thead><tr className="border-b border-line text-left"><th scope="col" className="py-2 pr-3">Role</th><th scope="col" className="py-2 pr-3">{name(a)}</th><th scope="col" className="py-2">{name(b)}</th></tr></thead>
        <tbody>{VERBS.map(([rel, l]) => <tr key={rel} className="border-b border-line align-top"><th scope="row" className="py-2 pr-3 text-left font-medium">{l}</th><td className="py-2 pr-3">{cell(a, rel)}</td><td className="py-2">{cell(b, rel)}</td></tr>)}</tbody></table></div>
      <p className="mt-2 text-xs text-muted">“Not recorded” means the Atlas has no sourced link. It does not mean that nobody holds the role.</p>
    </Card>
  );
}

/** Work through a topic's controls. Ticks stay in this browser and are never sent anywhere. */
export function ControlPlanner({ controls, topic }: { controls: ContentListItem[]; topic: string }) {
  const [done, setDone, ready] = useLocal<Record<string, boolean>>("atlas.plan", {});
  const all = controls.flatMap((c) => ((c.details as any)?.implementation_checklist ?? []).map((_: string, i: number) => `${c.slug}.${i}`));
  const n = all.filter((k) => done[k]).length;
  if (!controls.length) return null;
  return (
    <Card>
      <CardTitle sub="Tick what your team already does. Ticks are kept in this browser only. Do not use this to record real weaknesses." action={<><Button size="sm" onClick={() => window.print()}>Print</Button><Button size="sm" onClick={() => setDone((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !all.includes(k))))}>Clear</Button></>}>Practice checklist: {topic}</CardTitle>
      <p role="status" className="mb-3 text-sm">{ready ? n : 0} of {all.length} steps ticked</p>
      <div className="space-y-2">{controls.map((c) => { const d = c.details as any; return (
        <details key={c.slug} className="rounded-md border border-line p-3"><summary className="cursor-pointer text-sm"><span className="font-medium">{c.name}</span> <Badge>{d.csf_function}</Badge></summary>
          <p className="mt-2 text-xs text-muted">Owner: {d.owner_role}. Review: {d.review_frequency}.</p>
          <ul className="mt-2 space-y-1.5">{d.implementation_checklist.map((t: string, i: number) => { const k = `${c.slug}.${i}`; return <li key={k}><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!!done[k]} onChange={(e) => setDone((s) => ({ ...s, [k]: e.target.checked }))} />{t}</label></li>; })}</ul>
          <p className="mt-2 text-sm"><Link className="link" href={c.route}>Open the control</Link></p></details>); })}</div>
    </Card>
  );
}

const AI_ROWS = ["Useful for", "Human review", "Accessibility", "How to correct it", "Test with", "Privacy limit", "Bias to look for", "What stays uncertain"];
const AI_USES: { name: string; cells: string[] }[] = [
  { name: "Sorting documents", cells: ["Suggesting a file category or a likely duplicate", "A records officer confirms the category before a file is kept, released or destroyed", "Scanned pages need a readable text version first", "Reopen the file, fix the category and log who changed it", "Real categories in proportion, plus rare and handwritten types", "Keep sealed and personal files out of an outside tool", "Older or handwritten records may be sorted worse", "Whether tomorrow's documents look like the test set"] },
  { name: "Public search", cells: ["Finding published pages by meaning, not only by exact words", "Staff review the most common failed searches each month", "Results must work with a keyboard and a screen reader", "Give every result a way to report a wrong or outdated page", "Questions people really ask, in the languages they use", "Do not keep personal details typed into the search box", "Pages written in agency jargon may rank above plain ones", "Silence: people who gave up leave no record"] },
  { name: "Translation help", cells: ["A first draft for a qualified translator", "A qualified person approves any notice about rights, money or deadlines", "Check reading level, right-to-left layout and audio versions", "Publish a dated correction and tell the people who got the first version", "Local dialects, legal terms and place names", "Remove names and case details before drafting", "Quality differs widely between languages", "Whether readers understood the meaning, not only the words"] },
  { name: "Summaries", cells: ["Shortening a long public report for staff", "The reader checks each number and date against the source page", "Offer the full document in an accessible format too", "Withdraw the summary, not only edit it, if a finding is wrong", "Reports with exceptions, tables and changed conclusions", "Use only documents that are already public", "Minority views and exceptions may be dropped", "What was left out"] },
  { name: "Demand forecasts", cells: ["Planning staff hours for a busy season", "A manager compares the forecast with last year and with local knowledge", "Plan for phone and in-person demand, not only online", "Record each miss and update the model on a schedule", "Past years held back from training, including an unusual year", "Use counts, never individual histories", "Places with past barriers look like places with low need", "The range, not just the middle value"] },
];

export function AiReview() {
  const [u, setU] = useState(0);
  return (
    <Card>
      <CardTitle sub="Choose a use and read what has to be in place before it starts.">Five uses, reviewed</CardTitle>
      <div role="group" aria-label="AI use" className="flex flex-wrap gap-1.5">{AI_USES.map((x, i) => <Button key={x.name} size="sm" variant={i === u ? "primary" : "secondary"} aria-pressed={i === u} onClick={() => setU(i)}>{x.name}</Button>)}</div>
      <dl className="mt-4 divide-y divide-line text-sm" aria-live="polite">{AI_ROWS.map((r, i) => <div key={r} className="grid gap-1 py-2 sm:grid-cols-[180px_1fr]"><dt className="font-medium">{r}</dt><dd>{AI_USES[u].cells[i]}</dd></div>)}</dl>
      <p className="mt-3 rounded-md bg-caution-soft p-3 text-sm">None of these tools should decide who gets a benefit, who is investigated, how a vote is counted or what the law means. A person with authority decides, and the affected person can ask for a review.</p>
    </Card>
  );
}
