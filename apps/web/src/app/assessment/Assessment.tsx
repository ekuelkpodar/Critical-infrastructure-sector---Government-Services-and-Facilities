"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Field, Loading, cx, inputClass } from "@atlas/ui";
import { downloadBlob } from "@atlas/visualizations";
import { RadarChart } from "@/components/charts";
import { ConfirmButton } from "@/components/ConfirmButton";
import { useApp } from "@/components/Providers";
import { apiGet, apiSend, useApi, useLocal } from "@/lib/client";

type Practice = { key: string; text: string; evidence?: string; example_low: string; example_high: string };
type State = "scored" | "unknown" | "not_applicable";
type Template = { slug: string; name: string; summary: string; disclaimer: string; scale: { level: number; name: string; description: string }[]; domains: { key: string; name: string; practices: Practice[] }[]; states: string[]; demos: { slug: string; title: string; responses: ({ question_key: string } & Resp)[] }[] };
type Resp = { state: State; level: number | null; evidence_checked: boolean };
type Action = { domain: string; practice: string; level: number | null; why: string; role: string; success_measure: string; review_date: string };
type Report = { domains: { key: string; name: string; weight: number; mean: number | null; level_name: string | null; questions: number; applicable: number; coverage: string; scored: number; unknown: number; unanswered: number; not_applicable: number; read_more: string | null }[]; overall: number | null;
  coverage: { questions: number; scored: number; unknown: number; unanswered: number; not_applicable: number; evidence_confirmed: number; applicable: number; percent: number }; plan: Record<"30" | "90" | "365", Action[]>; target_level: number; levels: string[]; method: string; disclaimer: string };
const toMap = (rs: ({ question_key: string } & Resp)[]) => Object.fromEntries(rs.map((x) => [x.question_key, { state: x.state, level: x.level, evidence_checked: x.evidence_checked }]));
const GUEST_KEY = "atlas.assessment.guest.v2";

export function Assessment() {
  const { me } = useApp();
  const tpl = useApi<Template>("/assessment/template");
  const [guest, setGuest, ready] = useLocal<Record<string, Resp>>(GUEST_KEY, {});
  const [responses, setResponses] = useState<Record<string, Resp>>({});
  const [loaded, setLoaded] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  const [scoreError, setScoreError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [savedId, setSavedId] = useState<number | null>(null);
  const [title, setTitle] = useState("My assessment");
  const [status, setStatus] = useState<string | null>(null);
  const [demo, setDemo] = useState<string | null>(null);
  const [history, setHistory] = useState<{ saved_at: string; overall: number | null; scored: number; applicable: number }[]>([]);
  const canSave = !!me?.authenticated && ["organization_assessment_user", "reviewer", "administrator"].includes(me.role);
  const mine = useApi<{ items: { id: number; title: string; updated_at: string; overall: number | null; coverage_percent: number }[] }>(canSave ? "/assessments" : null);
  const seq = useRef(0);

  useEffect(() => { if (ready && !loaded) { setResponses(guest); setLoaded(true); } }, [ready, loaded, guest]);
  // Guest responses are mirrored to this browser only; saved assessments live on the server and are not mirrored.
  useEffect(() => { if (loaded && savedId === null && !demo) setGuest(responses); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [responses, loaded, savedId, demo]);

  const payload = useMemo(() => Object.entries(responses).map(([question_key, r]) => ({ question_key, ...r })), [responses]);
  useEffect(() => {
    if (!tpl.data) return;
    const id = ++seq.current;
    const t = setTimeout(() => { apiSend<Report>("POST", "/assessment/score", { responses: payload }).then((r) => { if (id === seq.current) { setReport(r); setScoreError(null); } }).catch((e) => { if (id === seq.current) setScoreError(e.message); }); }, 250);
    return () => clearTimeout(t);
  }, [payload, tpl.data]);

  if (tpl.loading) return <Loading label="Loading assessment" />;
  if (tpl.error || !tpl.data) return <ErrorState message={tpl.error ?? "Assessment template unavailable"} onRetry={tpl.reload} />;
  const t = tpl.data;
  const answer = (key: string, state: State | null, level: number | null = null) => { setDemo(null); setResponses((s) => { const n = { ...s }; if (state === null) delete n[key]; else n[key] = { state, level, evidence_checked: s[key]?.evidence_checked ?? false }; return n; }); };
  const tick = (key: string, v: boolean) => setResponses((s) => ({ ...s, [key]: { ...s[key], evidence_checked: v } }));
  const showDemo = (d: Template["demos"][number]) => { setSavedId(null); setHistory([]); setDemo(d.title); setResponses(toMap(d.responses)); setStatus(null); };
  const exportJson = () => downloadBlob("private-assessment.json", new Blob([JSON.stringify({ title: demo ?? title, fictional_demo: !!demo, exported_at: new Date().toISOString(), responses: payload, report, history }, null, 2)], { type: "application/json" }));

  async function save() {
    setStatus(null);
    try {
      const body = { title: title.trim() || "My assessment", responses: payload };
      const r = savedId ? await apiSend<any>("PUT", `/assessments/${savedId}`, body) : await apiSend<any>("POST", "/assessments", body);
      setSavedId(r.id); setHistory(r.history ?? []); setStatus(`Saved privately to your account at ${new Date().toLocaleTimeString()}.`); mine.reload();
    } catch (e: any) { setStatus(e.status === 401 ? "Your session has ended. Sign in again, then save. Your answers are still on this page." : `Could not save: ${e.message}`); }
  }
  async function load(id: number) {
    try { const r = await apiGet<any>(`/assessments/${id}`); setDemo(null); setResponses(toMap(r.responses)); setHistory(r.history ?? []); setSavedId(r.id); setTitle(r.title); setStatus(`Loaded “${r.title}”.`); }
    catch (e: any) { setStatus(`Could not load: ${e.message}`); }
  }
  async function remove(id: number) { try { await apiSend("DELETE", `/assessments/${id}`); if (savedId === id) { setSavedId(null); setResponses({}); } mine.reload(); setStatus("Assessment deleted."); } catch (e: any) { setStatus(`Could not delete: ${e.message}`); } }
  const startNew = () => { setDemo(null); setHistory([]); setSavedId(null); setResponses({}); setTitle("My assessment"); setStatus(null); };

  return (
    <div className="space-y-5">
      <Callout tone="caution" title="Read this first">{t.disclaimer}</Callout>
      <Card className="no-print"><CardTitle sub="All three are invented. Opening one does not change your own answers until you edit it.">See a finished example</CardTitle><div className="flex flex-wrap gap-2">{t.demos.map((d) => <Button key={d.slug} size="sm" aria-pressed={demo === d.title} onClick={() => showDemo(d)}>{d.title}</Button>)}{demo && <Button size="sm" variant="primary" onClick={() => { setDemo(null); setResponses(guest); }}>Back to my answers</Button>}</div></Card>
      {demo && <Callout tone="synthetic" title={demo}>Fictional answers, shown to explain the report.</Callout>}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <div className="min-w-0 space-y-3">
          <Card className="no-print">
            <h2 className="text-base font-semibold">The 0–5 scale</h2>
            <dl className="mt-2 grid gap-x-5 gap-y-1 text-sm sm:grid-cols-2">{t.scale.map((s) => <div key={s.level}><dt className="inline font-medium">{s.level} {s.name}: </dt><dd className="inline text-muted">{s.description}</dd></div>)}</dl>
            <ul className="mt-3 space-y-1 border-t border-line pt-3 text-sm">{t.states.map((x) => { const [h, r] = x.split(" :: "); return <li key={h}><span className="font-medium">{h[0].toUpperCase() + h.slice(1).replace(/_/g, " ")}: </span><span className="text-muted">{r}</span></li>; })}</ul>
          </Card>
          {t.domains.map((d) => {
            const dr = report?.domains.find((x) => x.key === d.key);
            const isOpen = open === d.key;
            return (
              <section key={d.key} className="rounded-lg border border-line bg-surface">
                <h2><button type="button" aria-expanded={isOpen} aria-controls={`dom-${d.key}`} onClick={() => setOpen(isOpen ? null : d.key)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left">
                  <span className="flex-1 font-semibold">{d.name}</span>
                  <span className="text-xs text-muted">{dr?.coverage ?? `0 of ${d.practices.length}`} scored</span>
                  {dr?.mean != null ? <Badge tone="accent">{dr.mean.toFixed(1)}, {dr.level_name}</Badge> : <Badge>Unscored</Badge>}
                </button></h2>
                <div id={`dom-${d.key}`} className={cx("border-t border-line px-4 py-3 print:block", !isOpen && "hidden")}>
                  <ul className="space-y-4">
                    {d.practices.map((p) => {
                      const r = responses[p.key];
                      return (
                        <li key={p.key}>
                          <fieldset>
                            <legend className="text-[0.95rem]">{p.text}</legend>
                            <p className="mt-1 text-xs text-muted">Low: {p.example_low} High: {p.example_high}</p>
                            <div className="mt-2 flex flex-wrap items-center gap-1">
                              {[...t.scale.map((x) => ({ id: String(x.level), short: String(x.level), long: x.name, state: "scored" as State, level: x.level as number | null })), { id: "unknown", short: "Unknown", long: "", state: "unknown" as State, level: null }, { id: "na", short: "Not applicable", long: "", state: "not_applicable" as State, level: null }].map((o) => { const on = !!r && r.state === o.state && r.level === o.level; return (
                                <label key={o.id} title={o.long || undefined} className={cx("relative grid h-8 min-w-8 cursor-pointer place-items-center rounded-md border px-2 text-sm font-medium has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent", on ? "border-transparent bg-accent text-accent-fg" : "border-line text-muted hover:text-fg")}><input type="radio" name={p.key} className="absolute inset-0 cursor-pointer opacity-0" checked={on} onChange={() => answer(p.key, o.state, o.level)} />{o.short}{o.long && <span className="sr-only"> {o.long}</span>}</label>); })}
                              {r && <button type="button" className="link ml-1 text-xs" onClick={() => answer(p.key, null)}>Clear</button>}
                              <span className="ml-1 text-xs text-muted">{!r ? "Unanswered" : r.state === "scored" ? t.scale.find((x) => x.level === r.level)?.name : r.state === "unknown" ? "Unknown, not scored" : "Not applicable, left out"}</span>
                            </div>
                            {r?.state === "scored" && <label className="mt-1.5 flex items-start gap-2 text-sm text-muted"><input type="checkbox" className="mt-1" checked={r.evidence_checked} onChange={(e) => tick(p.key, e.target.checked)} /><span>We checked the evidence. Example: {p.evidence}</span></label>}
                          </fieldset>
                        </li>
                      );
                    })}
                  </ul>
                  {dr?.read_more && <p className="mt-3 text-sm"><Link className="link" href={dr.read_more}>Read guidance for this domain</Link></p>}
                </div>
              </section>
            );
          })}
        </div>

        <div className="space-y-5">
          <Card aria-live="polite">
            <CardTitle sub={report ? `${report.coverage.scored} of ${report.coverage.applicable} applicable questions scored (${report.coverage.percent}%). Unknown: ${report.coverage.unknown}. Unanswered: ${report.coverage.unanswered}. Not applicable: ${report.coverage.not_applicable}.` : undefined}
              action={<><Button size="sm" onClick={() => window.print()}><Printer size={14} aria-hidden />Print</Button><Button size="sm" onClick={exportJson}>Export</Button></>}>Your profile</CardTitle>
            {scoreError && <p role="alert" className="text-sm text-danger">Scoring is unavailable: {scoreError}</p>}
            {report && report.coverage.scored === 0 && <p className="py-6 text-center text-sm text-muted">Open a domain and score a question to see your profile. Unscored answers are left out of averages.</p>}
            {report && report.coverage.scored > 0 && (
              <>
                <p className="num text-3xl font-semibold">{report.overall?.toFixed(1) ?? "—"}<span className="ml-2 text-sm font-normal text-muted">of 5, weighted mean of scored domains</span></p>
                <RadarChart title="Maturity by domain" description="Mean level of each scored domain. A domain with no score has a gap in the table and sits at the center of the chart." max={5} height={360} indicators={report.domains.map((d) => d.name)}
                  series={[{ name: demo ? "Fictional example" : "Your score", values: report.domains.map((d) => d.mean) }, { name: `Reference level (${report.target_level})`, slot: 2, values: report.domains.map(() => report.target_level) }]} />
                <p className="text-xs text-muted">{report.method} The reference level, “{report.levels[report.target_level]}”, is only a visual aid and not a requirement.</p>
                <div className="mt-3 overflow-x-auto"><table className="w-full text-sm"><caption className="mb-1 text-left font-semibold">Scores by domain</caption><thead><tr className="border-b border-line text-left text-xs text-muted"><th scope="col" className="py-1">Domain</th><th scope="col">Mean</th><th scope="col">Coverage</th><th scope="col">Unknown</th></tr></thead><tbody>{report.domains.map((d) => <tr key={d.key} className="border-b border-line"><th scope="row" className="py-1 text-left font-normal">{d.name}</th><td className="num">{d.mean?.toFixed(1) ?? "Unscored"}</td><td className="num">{d.coverage}</td><td className="num">{d.unknown}</td></tr>)}</tbody></table></div>
              </>
            )}
          </Card>
          {report && Object.values(report.plan).some((x) => x.length > 0) && (
            <Card><CardTitle sub="A starting point for a team talk. Choose what fits.">Action plan</CardTitle>
              {(["30", "90", "365"] as const).map((h) => <section key={h} className="mb-4 last:mb-0"><h3 className="text-sm font-semibold">Within {h} days <span className="font-normal text-muted">({report.plan[h].length})</span></h3>
                {!report.plan[h].length ? <p className="mt-1 text-sm text-muted">Nothing here.</p> : <ul className="mt-1.5 space-y-2 text-sm">{report.plan[h].map((x, i) => <li key={i} className="rounded-md border border-line p-2.5"><p>{x.practice}</p><p className="mt-1 text-xs text-muted">{x.domain}. {x.why}</p><dl className="mt-1 text-xs"><div><dt className="inline font-medium">Who: </dt><dd className="inline">{x.role}</dd></div><div><dt className="inline font-medium">Success: </dt><dd className="inline">{x.success_measure}</dd></div><div><dt className="inline font-medium">Review: </dt><dd className="num inline">{x.review_date}</dd></div></dl></li>)}</ul>}</section>)}</Card>
          )}
          {history.length > 0 && <Card><CardTitle sub="Only you can see this.">Saved history</CardTitle><ol className="space-y-1 text-sm">{history.map((h) => <li key={h.saved_at} className="flex justify-between"><span className="num text-muted">{h.saved_at.slice(0, 16).replace("T", " ")}</span><span className="num">{h.overall?.toFixed(1) ?? "Unscored"} ({h.scored} of {h.applicable})</span></li>)}</ol></Card>}
          <Card className="no-print">
            <CardTitle>Where your answers are kept</CardTitle>
            {canSave ? (
              <div className="space-y-3">
                <p className="text-sm text-muted">{savedId ? "Editing a saved assessment. It is stored on the server, visible only to you." : "Not saved to your account yet; currently kept in this browser."}</p>
                <Field label="Title (do not use a real facility name)"><input className={inputClass} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
                <div className="flex flex-wrap gap-2"><Button variant="primary" disabled={!!demo} onClick={save}>{savedId ? "Save changes" : "Save to my account"}</Button><Button onClick={startNew}>Start new</Button></div>
                {mine.data && mine.data.items.length > 0 && <ul className="divide-y divide-line text-sm">{mine.data.items.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-2 py-1.5"><button type="button" className="link text-left" onClick={() => load(a.id)}>{a.title}</button><span className="text-xs text-muted">{a.overall?.toFixed(1) ?? "Unscored"}, {a.coverage_percent}% scored, {a.updated_at.slice(0, 10)}</span><span className="ml-auto"><ConfirmButton confirmLabel="Delete" onConfirm={() => remove(a.id)}>Delete</ConfirmButton></span></li>)}</ul>}
              </div>
            ) : (
              <div className="space-y-2 text-sm text-muted">
                <p><strong className="text-fg">Guest mode.</strong> Your answers stay in this browser. They are sent for scoring and are not stored.</p>
                <p>{me?.authenticated ? "Your account type cannot save assessments." : <><Link className="link" href="/account">Create an account for private assessments</Link> to save privately and return later.</>}</p>
                <ConfirmButton confirmLabel="Clear all answers" onConfirm={() => setResponses({})}>Clear my answers</ConfirmButton>
              </div>
            )}
            {status && <p role="status" className="mt-2 text-sm">{status}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
