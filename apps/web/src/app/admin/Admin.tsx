"use client";
import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Badge, Button, Card, CardTitle, EmptyState, ErrorState, Field, Loading, Select, buttonClass, cx, humanize, inputClass } from "@atlas/ui";
import { useApp } from "@/components/Providers";
import { apiSend, useApi } from "@/lib/client";
import { ADMIN_VIEWS, localPath } from "@/lib/nav";

const when = (x: string | null) => (x ? x.slice(0, 16).replace("T", " ") : "Not decided");
type Tell = (m: string) => void;
async function act(tell: Tell, done: string, f: () => Promise<unknown>, reload: () => void) { try { await f(); tell(done); reload(); } catch (e: any) { tell(e.status === 401 ? "Your session has ended. Sign in again." : e.message); } }

export function Admin({ view }: { view: string }) {
  const { me } = useApp();
  const pathname = localPath(usePathname());
  const [msg, setMsg] = useState("");
  if (me === null) return <Loading label="Checking session" rows={1} />;
  if (!me.authenticated || !["reviewer", "administrator"].includes(me.role)) return <EmptyState title="Reviewer access required" action={<Link href="/account" className={buttonClass("primary")}>Go to account</Link>}>This area is for reviewers and administrators. An administrator grants roles.</EmptyState>;
  const admin = me.role === "administrator";
  return (
    <div className="space-y-5">
      <nav aria-label="Administration"><ul className="flex flex-wrap gap-1.5">{ADMIN_VIEWS.map((v) => <li key={v.key}><Link href={`/admin/${v.key}`} aria-current={pathname === `/admin/${v.key}` ? "page" : undefined} className={buttonClass(view === v.key ? "primary" : "secondary", "sm")}>{v.title}</Link></li>)}</ul></nav>
      <p role="status" className={cx("text-sm", msg && "rounded-md bg-surface-2 p-2")}>{msg}</p>
      {view === "review" && <Review tell={setMsg} />}{view === "publishing" && <Publishing tell={setMsg} />}{view === "ingestion" && <Ingestion tell={setMsg} admin={admin} />}
      {["users", "audit"].includes(view) && !admin && <EmptyState title="Administrator access required">Reviewers cannot open this view.</EmptyState>}
      {view === "users" && admin && <Users tell={setMsg} self={me.id ?? 0} />}{view === "audit" && admin && <Audit />}
    </div>
  );
}

function Review({ tell }: { tell: Tell }) {
  const q = useApi<{ items: any[]; can_publish: boolean }>("/admin/review");
  const [notes, setNotes] = useState<Record<number, string>>({});
  if (q.error) return <ErrorState message={q.error} onRetry={q.reload} />;
  if (!q.data) return <Loading />;
  const decide = (id: number, approve: boolean) => act(tell, approve ? "Approved. Your decision is in the audit log." : "Rejected.", () => apiSend("POST", `/admin/review/${id}`, { approve, notes: notes[id] || null }), q.reload);
  return <Card><CardTitle sub="Approve only an edition you have checked yourself. Your account and the time are recorded.">Staged editions</CardTitle>
    {!q.data.items.length && <EmptyState title="Nothing is waiting">Run an import to add an item.</EmptyState>}
    <ul className="space-y-3">{q.data.items.map((x) => <li key={x.id} className="rounded-lg border border-line p-3"><p className="flex flex-wrap items-center gap-2"><span className="font-medium">{x.title}</span><Badge tone={x.state === "pending" ? "caution" : x.state === "approved" ? "positive" : "danger"}>{x.state}</Badge><span className="text-xs text-muted">Submitted {when(x.submitted_at)}</span></p>
      {x.quality && <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted">{Object.entries(x.quality).filter(([, v]) => typeof v !== "object").map(([k, v]) => <div key={k}><dt className="inline">{humanize(k)}: </dt><dd className="num inline font-medium text-fg">{String(v)}</dd></div>)}</dl>}
      {x.notes && <p className="mt-1 text-xs text-muted">Notes: {x.notes}</p>}
      {x.state === "pending" && <div className="mt-3 flex flex-wrap items-end gap-2"><label className="min-w-52 flex-1 text-xs text-muted">Review notes<input className={inputClass} maxLength={500} value={notes[x.id] ?? ""} onChange={(e) => setNotes((n) => ({ ...n, [x.id]: e.target.value }))} /></label><Button size="sm" variant="primary" disabled={!q.data!.can_publish} title={q.data!.can_publish ? undefined : "Only an administrator can approve"} onClick={() => decide(x.id, true)}>Approve</Button><Button size="sm" onClick={() => decide(x.id, false)}>Reject</Button></div>}</li>)}</ul></Card>;
}

function Publishing({ tell }: { tell: Tell }) {
  const [table, setTable] = useState("services");
  const [filter, setFilter] = useState("");
  const [reason, setReason] = useState("");
  const d = useApi<{ items: any[]; tables: Record<string, string>; can_publish: boolean }>(`/admin/content/${table}`);
  if (d.error) return <ErrorState message={d.error} onRetry={d.reload} />;
  if (!d.data) return <Loading />;
  const go = (slug: string, action: string) => act(tell, `${humanize(action)} recorded for ${slug}. The change log shows it.`, () => apiSend("POST", `/admin/content/${table}/${slug}`, { action, reason: reason.trim() }), d.reload);
  const ok = d.data.can_publish && reason.trim().length >= 3;
  return <Card><CardTitle sub="Retracting removes a record from pages, search, the graph and exports at once.">Records</CardTitle>
    <div className="grid gap-3 md:grid-cols-3"><Select label="Record type" value={table} onChange={setTable} options={Object.entries(d.data.tables).map(([value, label]) => ({ value, label }))} /><label className="text-xs font-medium text-muted">Find<input type="search" className={`${inputClass} mt-1`} value={filter} onChange={(e) => setFilter(e.target.value)} /></label><Field label="Reason (required, public)" htmlFor="why"><input id="why" className={inputClass} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></Field></div>
    {!d.data.can_publish && <p className="mt-2 text-sm text-muted">Reviewers can read this list. An administrator makes changes.</p>}
    <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[560px] text-sm"><caption className="sr-only">Records and their state</caption><thead><tr className="border-b border-line text-left text-xs text-muted"><th scope="col" className="py-1.5">Record</th><th scope="col">State</th><th scope="col">Sources opened</th><th scope="col">Action</th></tr></thead>
      <tbody>{d.data.items.filter((x) => x.name.toLowerCase().includes(filter.trim().toLowerCase())).map((x) => <tr key={x.slug} className="border-b border-line"><th scope="row" className="py-1.5 pr-3 text-left font-normal">{x.name}</th><td className="pr-3">{x.status}</td><td className="num pr-3">{x.last_verified ?? "Not yet"}</td><td><span className="flex gap-1.5">{x.status === "archived" ? <Button size="sm" disabled={!ok} onClick={() => go(x.slug, "restore")}>Restore</Button> : <>{!["approved", "published"].includes(x.status) && <Button size="sm" disabled={!ok} onClick={() => go(x.slug, "approve")}>Approve</Button>}<Button size="sm" disabled={!ok} onClick={() => go(x.slug, "retract")}>Retract</Button></>}</span></td></tr>)}</tbody></table></div></Card>;
}

function Ingestion({ tell, admin }: { tell: Tell; admin: boolean }) {
  const d = useApi<any>("/admin/ingestion");
  const [reason, setReason] = useState("");
  if (d.error) return <ErrorState message={d.error} onRetry={d.reload} />;
  if (!d.data) return <Loading />;
  const cell = (v: unknown) => (v === null || v === undefined ? "" : typeof v === "object" ? JSON.stringify(v) : String(v));
  const table = (rows: any[], title: string) => { const keys = rows[0] ? Object.keys(rows[0]).filter((k) => !["id", "quality", "source_urls", "checksum"].includes(k)).slice(0, 7) : []; return <Card><CardTitle>{title}</CardTitle>{!rows.length ? <EmptyState title="Nothing recorded" /> : <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm"><caption className="sr-only">{title}</caption><thead><tr className="border-b border-line text-left text-xs text-muted">{keys.map((k) => <th key={k} scope="col" className="py-1.5 pr-3">{humanize(k)}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={r.id ?? i} className="border-b border-line align-top">{keys.map((k) => <td key={k} className="max-w-64 break-words py-1.5 pr-3">{cell(r[k])}</td>)}</tr>)}</tbody></table></div>}</Card>; };
  const sets = [...new Set<string>(d.data.versions.map((v: any) => v.dataset))];
  return <div className="space-y-5"><Card><p className="text-sm">{d.data.how_to_refresh}</p>{admin && sets.length > 0 && <Rollback sets={sets} reason={reason} setReason={setReason} go={(slug) => act(tell, `Rolled back ${slug}.`, () => apiSend("POST", `/admin/datasets/${slug}/rollback`, { reason }), d.reload)} />}</Card>{table(d.data.jobs, "Import jobs")}{table(d.data.versions, "Editions")}</div>;
}
function Rollback({ sets, reason, setReason, go }: { sets: string[]; reason: string; setReason: (v: string) => void; go: (s: string) => void }) {
  const [slug, setSlug] = useState(sets[0]);
  return <div className="mt-4 grid items-end gap-3 md:grid-cols-[1fr_1fr_auto]"><Select label="Roll back a dataset to its previous edition" value={slug} onChange={setSlug} options={sets.map((s) => ({ value: s, label: s }))} /><label className="text-xs font-medium text-muted">Reason (required, public)<input className={`${inputClass} mt-1`} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} /></label><Button disabled={reason.trim().length < 3} onClick={() => go(slug)}>Roll back</Button></div>;
}

function Users({ tell, self }: { tell: Tell; self: number }) {
  const u = useApi<{ roles: string[]; items: any[] }>("/admin/users");
  if (u.error) return <ErrorState message={u.error} onRetry={u.reload} />;
  if (!u.data) return <Loading />;
  return <Card><CardTitle>Accounts</CardTitle><div className="overflow-x-auto"><table className="w-full min-w-[520px] text-sm"><caption className="sr-only">Accounts and roles</caption><thead><tr className="border-b border-line text-left text-xs text-muted"><th scope="col" className="py-1.5">Email</th><th scope="col">Role</th><th scope="col">Joined</th></tr></thead><tbody>{u.data.items.map((x) => <tr key={x.id} className="border-b border-line"><th scope="row" className="py-1.5 pr-3 text-left font-normal">{x.email}</th><td className="pr-3"><label><span className="sr-only">Role for {x.email}</span><select className="rounded border border-line bg-surface px-2 py-1" value={x.role} disabled={x.id === self} onChange={(e) => act(tell, "Role updated.", () => apiSend("PUT", `/admin/users/${x.id}/role`, { role: e.target.value }), u.reload)}>{u.data!.roles.map((r) => <option key={r} value={r}>{humanize(r)}</option>)}</select></label></td><td className="num">{x.created_at.slice(0, 10)}</td></tr>)}</tbody></table></div></Card>;
}

function Audit() {
  const a = useApi<{ items: any[] }>("/admin/audit?limit=100");
  if (a.error) return <ErrorState message={a.error} onRetry={a.reload} />;
  if (!a.data) return <Loading />;
  return <Card><CardTitle sub="Assessment answers are never written here.">Audit log</CardTitle><ol className="divide-y divide-line text-sm">{a.data.items.map((x) => <li key={x.id} className="flex flex-wrap gap-x-4 py-1.5"><span className="num text-muted">{when(x.at)}</span><span className="font-mono text-xs">{x.action}</span><span className="break-all">{x.target ?? ""}</span><span className="ml-auto text-xs text-muted">{x.actor_role ?? "system"}</span></li>)}</ol></Card>;
}
