"use client";
import { useState } from "react";
import Link from "next/link";
import type { ObservationRow } from "@atlas/types";
import { Card, CardTitle, Select, buttonClass } from "@atlas/ui";
import { useApi } from "@/lib/client";
import { QUESTIONS, briefPath, parseKey } from "@/lib/briefs";

export function BriefBuilder() {
  const [id, setId] = useState(QUESTIONS[0].id);
  const [place, setPlace] = useState("US");
  const [off, setOff] = useState<number[]>([]);
  const places = useApi<{ rows: ObservationRow[] }>("/observations?metric=resident-population&period=2025");
  const metrics = useApi<{ metrics: { slug: string; name: string; entities: { key: string; label: string }[] }[] }>("/metrics");
  const q = QUESTIONS.find((x) => x.id === id)!;
  const figures = q.metrics.map((_, i) => i + 1).filter((n) => !off.includes(n));
  const label = (key: string) => { const m = parseKey(key)!; const x = metrics.data?.metrics.find((y) => y.slug === m.metric); const e = x?.entities.find((y) => y.key === m.entity)?.label; return x ? `${x.name}${e && e !== x.name ? `: ${e}` : ""}, ${m.period}` : m.metric; };
  return (
    <Card><CardTitle sub="The link holds only a question, a place and figure numbers.">Build a brief</CardTitle>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-3"><Select label="Question" value={id} onChange={(v) => { setId(v); setOff([]); }} options={QUESTIONS.map((x) => ({ value: x.id, label: x.question }))} /><Select label="Place" value={place} onChange={setPlace} options={(places.data?.rows ?? [{ region: "US", region_name: "United States" } as ObservationRow]).map((r) => ({ value: r.region, label: r.region_name }))} /></div>
        <fieldset><legend className="mb-1 text-xs font-medium text-muted">Figures to include</legend><ul className="space-y-1.5">{q.metrics.map((k, i) => <li key={k}><label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" checked={!off.includes(i + 1)} onChange={(e) => setOff((o) => e.target.checked ? o.filter((x) => x !== i + 1) : [...o, i + 1])} />{label(k)}</label></li>)}</ul></fieldset>
      </div>
      <div className="mt-4">{figures.length ? <Link className={buttonClass("primary")} href={briefPath(id, place, figures, q.metrics.length)}>Open the brief</Link> : <p className="text-sm text-muted">Choose at least one figure.</p>}</div></Card>
  );
}
