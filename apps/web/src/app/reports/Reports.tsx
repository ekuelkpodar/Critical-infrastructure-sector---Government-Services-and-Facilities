"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { Printer, Trash2 } from "lucide-react";
import { Button, Callout, Card, CardTitle, EmptyState, Field, SourceList, inputClass } from "@atlas/ui";
import { downloadBlob, toCsv } from "@atlas/visualizations";
import { ConfirmButton } from "@/components/ConfirmButton";
import { useApp } from "@/components/Providers";
import { BOOKMARKS_KEY, type Bookmark, apiGet, apiSend, useApi, useLocal } from "@/lib/client";

type Resolved = { path: string; found: boolean; title: string | null; type: string | null; summary: string | null; sources: any[] };

export function Reports() {
  const { me } = useApp();
  const [bookmarks, setBookmarks, ready] = useLocal<Bookmark[]>(BOOKMARKS_KEY, []);
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [title, setTitle] = useState("Chemical sector brief");
  const [intro, setIntro] = useState("");
  const [info, setInfo] = useState<Record<string, Resolved>>({});
  const [shared, setShared] = useState<{ path: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const mine = useApi<{ items: { token: string; title: string; items: number; created_at: string }[] }>(me?.authenticated ? "/collections/mine" : null);
  const chosen = bookmarks.filter((b) => picked[b.path] ?? true);

  useEffect(() => {
    const paths = bookmarks.map((b) => b.path.split("?")[0]).filter((p) => !info[p]);
    if (!paths.length) return;
    apiGet<{ items: Resolved[] }>(`/resolve?paths=${encodeURIComponent(Array.from(new Set(paths)).slice(0, 40).join(","))}`).then((r) => setInfo((s) => ({ ...s, ...Object.fromEntries(r.items.map((i) => [i.path, i])) }))).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookmarks]);

  async function share() {
    setBusy(true); setError(null); setShared(null);
    try { const r = await apiSend<{ token: string; path: string }>("POST", "/collections", { title, description: intro || null, items: chosen.map((b) => ({ path: b.path, title: b.title, note: notes[b.path] || null })) }); setShared(r); mine.reload(); }
    catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  const exportCsv = () => downloadBlob("atlas-bookmarks.csv", new Blob([toCsv(["title", "url", "saved"], bookmarks.map((b) => [b.title, `${window.location.origin}${b.path}`, b.added]))], { type: "text/csv" }));

  if (!ready) return null;
  if (bookmarks.length === 0) return (
    <div className="space-y-5">
      <EmptyState title="Nothing saved yet" action={<Link href="/overview" className="rounded-md bg-accent px-3 py-1.5 text-sm font-medium text-accent-fg">Start with the National Overview</Link>}>Use the <strong>Save</strong> button at the top of any page. Saved pages are kept in this browser and can be turned into a brief or a shared collection here.</EmptyState>
      <Sharing />
    </div>
  );
  return (
    <div className="space-y-5">
      <div className="no-print grid gap-5 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card>
          <CardTitle sub="Stored in this browser only. Tick the pages to include in the brief or collection, and add a note to each if you like." action={<><Button size="sm" onClick={exportCsv}>Export CSV</Button><ConfirmButton confirmLabel="Remove all" onConfirm={() => setBookmarks([])}>Remove all</ConfirmButton></>}>Saved pages ({bookmarks.length})</CardTitle>
          <ul className="divide-y divide-line">
            {bookmarks.map((b) => (
              <li key={b.path} className="flex flex-wrap items-start gap-3 py-2.5">
                <input type="checkbox" className="mt-1.5" aria-label={`Include ${b.title}`} checked={picked[b.path] ?? true} onChange={(e) => setPicked((s) => ({ ...s, [b.path]: e.target.checked }))} />
                <div className="min-w-0 flex-1">
                  <Link href={b.path} className="link font-medium">{b.title}</Link>
                  <p className="truncate text-xs text-muted">{b.path} · saved {b.added.slice(0, 10)}</p>
                  <label className="mt-1 block"><span className="sr-only">Note for {b.title}</span><input className={`${inputClass} !py-1 text-xs`} maxLength={300} placeholder="Add a note (optional)" value={notes[b.path] ?? ""} onChange={(e) => setNotes((s) => ({ ...s, [b.path]: e.target.value }))} /></label>
                </div>
                <button type="button" aria-label={`Remove ${b.title}`} className="rounded p-1.5 text-muted hover:bg-surface-2 hover:text-danger" onClick={() => setBookmarks((bs) => bs.filter((x) => x.path !== b.path))}><Trash2 size={15} aria-hidden /></button>
              </li>
            ))}
          </ul>
        </Card>
        <div className="space-y-5">
          <Card>
            <CardTitle>Build a brief</CardTitle>
            <div className="space-y-3">
              <Field label="Title"><input className={inputClass} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
              <Field label="Introduction (optional)"><textarea className={inputClass} rows={3} maxLength={500} value={intro} onChange={(e) => setIntro(e.target.value)} /></Field>
              <Button variant="primary" disabled={!chosen.length} onClick={() => window.print()}><Printer size={15} aria-hidden />Print or save as PDF ({chosen.length} pages)</Button>
              <p className="text-xs text-muted">The brief below is what prints: each page’s summary with its sources. Use your browser’s “Save as PDF”.</p>
            </div>
          </Card>
          <Card>
            <CardTitle>Share as a public collection</CardTitle>
            {me?.authenticated ? (
              <div className="space-y-3">
                <p className="text-sm text-muted">Creates a link anyone can open. Only public Atlas pages can be included; private areas are rejected by the server.</p>
                <Button disabled={busy || !chosen.length || !title.trim()} onClick={share}>{busy ? "Publishing…" : `Publish collection (${chosen.length} pages)`}</Button>
                {error && <p role="alert" className="text-sm text-danger">{error}</p>}
                {shared && <p role="status" className="rounded-md bg-positive-soft p-2 text-sm">Published: <Link className="link break-all" href={shared.path}>{typeof window !== "undefined" ? window.location.origin : ""}{shared.path}</Link></p>}
              </div>
            ) : <p className="text-sm text-muted"><Link className="link" href="/account">Sign in</Link> to publish a collection. Bookmarks and briefs work without an account.</p>}
          </Card>
        </div>
      </div>

      <section aria-label="Brief preview" className="rounded-lg border border-line bg-surface p-6 print:border-0 print:p-0">
        <p className="text-xs uppercase tracking-wide text-muted">Chemical Intelligence Atlas · Applied Insight · Educational brief · {new Date().toISOString().slice(0, 10)}</p>
        <h2 className="mt-1 text-2xl font-semibold">{title || "Untitled brief"}</h2>
        {intro && <p className="mt-2 max-w-[75ch]">{intro}</p>}
        <ol className="mt-5 space-y-5">
          {chosen.map((b, n) => { const r = info[b.path.split("?")[0]]; return (
            <li key={b.path} className="break-inside-avoid">
              <h3 className="text-lg font-semibold">{n + 1}. {b.title}</h3>
              <p className="text-xs text-muted">{r?.type ? `${r.type} · ` : ""}{typeof window !== "undefined" ? window.location.origin : ""}{b.path}</p>
              {notes[b.path] && <p className="mt-1 border-l-2 border-accent pl-3 text-sm italic">{notes[b.path]}</p>}
              {r?.summary && <p className="mt-1 max-w-[75ch] text-[0.95rem]">{r.summary}</p>}
              {r?.sources?.length ? <div className="mt-2"><SourceList sources={r.sources} /></div> : null}
            </li>); })}
        </ol>
        {!chosen.length && <p className="mt-4 text-sm text-muted">Tick at least one saved page to build a brief.</p>}
        <p className="mt-6 border-t border-line pt-3 text-xs text-muted">Educational summary of public, aggregated information. Not legal, safety or compliance advice. Verify figures against the cited sources; statistics carry their reporting period and limitations on the linked pages.</p>
      </section>
      <Sharing mine={mine.data?.items} onDelete={async (token) => { await apiSend("DELETE", `/collections/${token}`); mine.reload(); }} />
    </div>
  );
}

function Sharing({ mine, onDelete }: { mine?: { token: string; title: string; items: number; created_at: string }[]; onDelete?: (token: string) => void }) {
  return (
    <div className="no-print space-y-5">
      {mine && mine.length > 0 && (
        <Card>
          <CardTitle>Your published collections</CardTitle>
          <ul className="divide-y divide-line text-sm">{mine.map((c) => <li key={c.token} className="flex flex-wrap items-center gap-3 py-2"><Link className="link font-medium" href={`/collections/${c.token}`}>{c.title}</Link><span className="text-muted">{c.items} pages · {c.created_at.slice(0, 10)}</span><span className="ml-auto"><ConfirmButton confirmLabel="Unpublish" onConfirm={() => onDelete?.(c.token)}>Unpublish</ConfirmButton></span></li>)}</ul>
        </Card>
      )}
      <Callout title="Other ways to share">Every page has <strong>Copy link</strong> (filters and selections are kept in the URL), <strong>Cite</strong> and <strong>Print / PDF</strong>. Every chart can be downloaded as SVG, PNG or CSV with its source line. Private assessments can only be printed by their owner and can never be placed in a collection.</Callout>
    </div>
  );
}
