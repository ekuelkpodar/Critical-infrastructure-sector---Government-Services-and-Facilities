"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Printer } from "lucide-react";
import { Badge, Button, Callout, Card, CardTitle, ErrorState, Field, Loading, cx, inputClass } from "@atlas/ui";
import { RadarChart } from "@/components/charts";
import { ConfirmButton } from "@/components/ConfirmButton";
import { useApp } from "@/components/Providers";
import { apiGet, apiSend, useApi, useLocal } from "@/lib/client";

type Practice = { key: string; text: string; evidence?: string };
type Template = { slug: string; name: string; summary: string; disclaimer: string; scale: { level: number; name: string; description: string }[]; domains: { key: string; name: string; practices: Practice[] }[] };
type Resp = { level: number; evidence_checked: boolean };
type Report = { domains: { key: string; name: string; average: number | null; assessed: number; practices: number; level_name: string; read_more: string | null }[]; overall: number | null; completion: { practices: number; assessed: number; evidence_confirmed: number; percent_assessed: number };
  roadmap: Record<"Now" | "Next" | "Later", { domain: string; practice: string; level: number; level_name: string; evidence_to_build: string | null; read_more: string | null; reason?: string }[]>; target_level: number; levels: string[] };
const GUEST_KEY = "atlas.assessment.guest";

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
  const canSave = !!me?.authenticated && ["organization_assessment_user", "reviewer", "administrator"].includes(me.role);
  const mine = useApi<{ items: { id: number; title: string; updated_at: string; overall: number | null; percent_assessed: number }[] }>(canSave ? "/assessments" : null);
  const seq = useRef(0);

  useEffect(() => { if (ready && !loaded) { setResponses(guest); setLoaded(true); } }, [ready, loaded, guest]);
  // Guest responses are mirrored to this browser only; saved assessments live on the server and are not mirrored.
  useEffect(() => { if (loaded && savedId === null) setGuest(responses); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [responses, loaded, savedId]);

  const payload = useMemo(() => Object.entries(responses).filter(([, r]) => r.level > 0 || r.evidence_checked).map(([question_key, r]) => ({ question_key, level: r.level, evidence_checked: r.evidence_checked })), [responses]);
  useEffect(() => {
    if (!tpl.data) return;
    const id = ++seq.current;
    const t = setTimeout(() => { apiSend<Report>("POST", "/assessment/score", { responses: payload }).then((r) => { if (id === seq.current) { setReport(r); setScoreError(null); } }).catch((e) => { if (id === seq.current) setScoreError(e.message); }); }, 250);
    return () => clearTimeout(t);
  }, [payload, tpl.data]);

  if (tpl.loading) return <Loading label="Loading assessment" />;
  if (tpl.error || !tpl.data) return <ErrorState message={tpl.error ?? "Assessment template unavailable"} onRetry={tpl.reload} />;
  const t = tpl.data;
  const set = (key: string, patch: Partial<Resp>) => setResponses((s) => ({ ...s, [key]: { ...(s[key] ?? { level: 0, evidence_checked: false }), ...patch } }));

  async function save() {
    setStatus(null);
    try {
      const body = { title: title.trim() || "My assessment", responses: payload };
      const r = savedId ? await apiSend<any>("PUT", `/assessments/${savedId}`, body) : await apiSend<any>("POST", "/assessments", body);
      setSavedId(r.id); setStatus(`Saved privately to your account at ${new Date().toLocaleTimeString()}.`); mine.reload();
    } catch (e: any) { setStatus(`Could not save: ${e.message}`); }
  }
  async function load(id: number) {
    try { const r = await apiGet<any>(`/assessments/${id}`); setResponses(Object.fromEntries(r.responses.map((x: any) => [x.question_key, { level: x.level, evidence_checked: x.evidence_checked }]))); setSavedId(r.id); setTitle(r.title); setStatus(`Loaded “${r.title}”.`); }
    catch (e: any) { setStatus(`Could not load: ${e.message}`); }
  }
  async function remove(id: number) { try { await apiSend("DELETE", `/assessments/${id}`); if (savedId === id) { setSavedId(null); setResponses({}); } mine.reload(); setStatus("Assessment deleted."); } catch (e: any) { setStatus(`Could not delete: ${e.message}`); } }
  const startNew = () => { setSavedId(null); setResponses({}); setTitle("My assessment"); setStatus(null); };

  return (
    <div className="space-y-5">
      <Callout tone="caution" title="Read this first">{t.disclaimer} Do not enter sensitive operational details: only a level and an evidence tick are recorded for each practice.</Callout>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,460px)]">
        <div className="min-w-0 space-y-3">
          <Card className="no-print">
            <h2 className="text-base font-semibold">The 0–5 scale</h2>
            <dl className="mt-2 grid gap-x-5 gap-y-1 text-sm sm:grid-cols-2">{t.scale.map((s) => <div key={s.level}><dt className="inline font-medium">{s.level} {s.name}: </dt><dd className="inline text-muted">{s.description}</dd></div>)}</dl>
          </Card>
          {t.domains.map((d) => {
            const dr = report?.domains.find((x) => x.key === d.key);
            const isOpen = open === d.key;
            return (
              <section key={d.key} className="rounded-lg border border-line bg-surface">
                <h2><button type="button" aria-expanded={isOpen} aria-controls={`dom-${d.key}`} onClick={() => setOpen(isOpen ? null : d.key)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left">
                  <span className="flex-1 font-semibold">{d.name}</span>
                  <span className="text-xs text-muted">{dr?.assessed ?? 0} of {d.practices.length} rated</span>
                  {dr?.average != null ? <Badge tone={dr.average >= 3 ? "positive" : dr.average >= 2 ? "accent" : "caution"}>{dr.average.toFixed(1)} · {dr.level_name}</Badge> : <Badge>Not assessed</Badge>}
                </button></h2>
                <div id={`dom-${d.key}`} className={cx("border-t border-line px-4 py-3 print:block", !isOpen && "hidden")}>
                  <ul className="space-y-4">
                    {d.practices.map((p) => {
                      const r = responses[p.key] ?? { level: 0, evidence_checked: false };
                      return (
                        <li key={p.key}>
                          <fieldset>
                            <legend className="text-[0.95rem]">{p.text}</legend>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1" role="radiogroup" aria-label={`Maturity level for: ${p.text}`}>
                              {t.scale.map((s) => <button key={s.level} type="button" role="radio" aria-checked={r.level === s.level} title={`${s.level} ${s.name}: ${s.description}`} onClick={() => set(p.key, { level: s.level })}
                                className={cx("h-8 min-w-8 rounded-md border px-2 text-sm font-medium", r.level === s.level ? "border-transparent bg-accent text-accent-fg" : "border-line text-muted hover:text-fg")}>{s.level}<span className="sr-only"> {s.name}</span></button>)}
                              <span className="ml-2 text-xs text-muted">{t.scale.find((s) => s.level === r.level)?.name}</span>
                            </div>
                            <label className="mt-1.5 flex items-start gap-2 text-sm text-muted"><input type="checkbox" className="mt-1" checked={r.evidence_checked} onChange={(e) => set(p.key, { evidence_checked: e.target.checked })} /><span>We have evidence for this{p.evidence ? <> — for example: {p.evidence}</> : null}</span></label>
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
            <CardTitle sub={report ? `${report.completion.assessed} of ${report.completion.practices} practices rated (${report.completion.percent_assessed}%) · evidence confirmed for ${report.completion.evidence_confirmed}` : undefined}
              action={<Button size="sm" onClick={() => window.print()}><Printer size={14} aria-hidden />Print private report</Button>}>Your profile</CardTitle>
            {scoreError && <p role="alert" className="text-sm text-danger">Scoring is unavailable: {scoreError}</p>}
            {report && report.completion.assessed === 0 && <p className="py-6 text-center text-sm text-muted">Open a domain and rate a practice to see your profile. Unrated practices are left out of averages — they are not counted as zero.</p>}
            {report && report.completion.assessed > 0 && (
              <>
                <p className="num text-3xl font-semibold">{report.overall?.toFixed(1) ?? "—"}<span className="ml-2 text-sm font-normal text-muted">of 5 · average of rated domains</span></p>
                <RadarChart title="Maturity by domain" description="Average self-rated level for each domain; unrated domains are shown at the centre." max={5} height={360} indicators={report.domains.map((d) => d.name)}
                  series={[{ name: "Your rating", values: report.domains.map((d) => d.average) }, { name: `Illustrative baseline (${report.target_level})`, slot: 2, values: report.domains.map(() => report.target_level) }]} />
                <p className="text-xs text-muted">The baseline is an illustrative reference at “{report.levels[report.target_level]}”, not a required or regulatory level.</p>
              </>
            )}
          </Card>
          {report && report.completion.assessed > 0 && (
            <Card>
              <CardTitle sub="Built from your lowest-rated practices. A starting point for discussion, not professional advice.">Improvement roadmap</CardTitle>
              {(["Now", "Next", "Later"] as const).map((h) => (
                <div key={h} className="mb-3 last:mb-0">
                  <h3 className="flex items-center gap-2 text-sm font-semibold"><Badge tone={h === "Now" ? "danger" : h === "Next" ? "caution" : "neutral"}>{h}</Badge>{h === "Now" ? "Practices at Initial" : h === "Next" ? "Practices at Developing" : "Confirm evidence for defined practices"} <span className="font-normal text-muted">({report.roadmap[h].length})</span></h3>
                  {report.roadmap[h].length === 0 ? <p className="mt-1 text-sm text-muted">Nothing in this horizon.</p> : (
                    <ul className="mt-1.5 space-y-1.5 text-sm">{report.roadmap[h].slice(0, 8).map((a, i) => <li key={i} className="rounded-md border border-line p-2"><p><span className="text-xs text-muted">{a.domain} · </span>{a.practice}</p>{a.evidence_to_build && <p className="mt-0.5 text-xs text-muted">Evidence to build: {a.evidence_to_build}</p>}</li>)}{report.roadmap[h].length > 8 && <li className="text-xs text-muted">and {report.roadmap[h].length - 8} more</li>}</ul>
                  )}
                </div>
              ))}
            </Card>
          )}
          <Card className="no-print">
            <CardTitle>Where your answers are kept</CardTitle>
            {canSave ? (
              <div className="space-y-3">
                <p className="text-sm text-muted">{savedId ? "Editing a saved assessment. It is stored on the server, visible only to you." : "Not saved to your account yet; currently kept in this browser."}</p>
                <Field label="Title"><input className={inputClass} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
                <div className="flex flex-wrap gap-2"><Button variant="primary" onClick={save}>{savedId ? "Save changes" : "Save to my account"}</Button><Button onClick={startNew}>Start new</Button></div>
                {mine.data && mine.data.items.length > 0 && <ul className="divide-y divide-line text-sm">{mine.data.items.map((a) => <li key={a.id} className="flex flex-wrap items-center gap-2 py-1.5"><button type="button" className="link text-left" onClick={() => load(a.id)}>{a.title}</button><span className="text-xs text-muted">{a.overall?.toFixed(1) ?? "—"} · {a.percent_assessed}% rated · {a.updated_at.slice(0, 10)}</span><span className="ml-auto"><ConfirmButton confirmLabel="Delete" onConfirm={() => remove(a.id)}>Delete</ConfirmButton></span></li>)}</ul>}
              </div>
            ) : (
              <div className="space-y-2 text-sm text-muted">
                <p><strong className="text-fg">Guest mode.</strong> Your ratings are stored only in this browser and are scored without being saved or logged by the server.</p>
                <p>{me?.authenticated ? "Your account type cannot save assessments. Register an organisation assessment account to save privately." : <><Link className="link" href="/account">Create an organisation assessment account</Link> to save privately and return later.</>}</p>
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
