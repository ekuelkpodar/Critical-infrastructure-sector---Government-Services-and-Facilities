"use client";
import { useState } from "react";
import Link from "next/link";
import { Badge, Button, Callout, Card, DefinitionList, Field, Loading, cx, inputClass } from "@atlas/ui";
import { ConfirmButton } from "@/components/ConfirmButton";
import { type Me, useApp } from "@/components/Providers";
import { apiSend } from "@/lib/client";

const ROLE: Record<string, string> = { registered_learner: "Registered learner", organization_assessment_user: "Private assessment user", research_contributor: "Research contributor", reviewer: "Reviewer", administrator: "Administrator" };

export function Account() {
  const { me, setMe, logout } = useApp();
  const [tab, setTab] = useState<"login" | "register">("login");
  const [form, setForm] = useState({ email: "", password: "", display_name: "", purpose: "registered_learner" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (me === null) return <Loading label="Checking session" rows={1} />;

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setError(null);
    try {
      const body = tab === "login" ? { email: form.email, password: form.password } : { email: form.email, password: form.password, display_name: form.display_name || null, purpose: form.purpose };
      setMe(await apiSend<Me>("POST", tab === "login" ? "/auth/login" : "/auth/register", body));
      setForm((f) => ({ ...f, password: "" }));
    } catch (err: any) { setError(err.message); } finally { setBusy(false); }
  }

  if (me.authenticated) {
    const staff = ["reviewer", "administrator"].includes(me.role);
    return (
      <div className="grid max-w-3xl gap-5">
        <Card>
          <h2 className="text-base font-semibold">Signed in</h2>
          <div className="mt-3"><DefinitionList items={[["Email", me.email], ["Display name", me.display_name || "Not set"], ["Role", <Badge key="r" tone="accent">{ROLE[me.role] ?? me.role}</Badge>]]} /></div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href="/assessment" className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:bg-surface-2">Self-assessment</Link>
            <Link href="/reports" className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:bg-surface-2">Reports and sharing</Link>
            {staff && <Link href="/admin/review" className="rounded-md border border-line bg-surface px-3 py-1.5 text-sm font-medium hover:bg-surface-2">Administration</Link>}
            <Button onClick={() => logout()}>Sign out</Button>
          </div>
        </Card>
        <Card>
          <h2 className="text-base font-semibold">Delete account</h2>
          <p className="mt-1 text-sm text-muted">Permanently deletes your account, saved assessments, learning progress, published collections and sessions. This cannot be undone.</p>
          <div className="mt-3"><ConfirmButton variant="secondary" confirmLabel="Permanently delete my account" onConfirm={async () => { try { await apiSend("DELETE", "/me"); setMe({ authenticated: false, role: "public" }); } catch (e: any) { setError(e.message); } }}>Delete my account…</ConfirmButton></div>
          {error && <p role="alert" className="mt-2 text-sm text-danger">{error}</p>}
        </Card>
      </div>
    );
  }
  return (
    <div className="grid max-w-4xl gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <Card>
        <div role="tablist" aria-label="Account" className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-surface-2 p-1">
          {(["login", "register"] as const).map((t) => <button key={t} type="button" role="tab" aria-selected={tab === t} onClick={() => { setTab(t); setError(null); }} className={cx("rounded-md px-3 py-1.5 text-sm font-medium", tab === t ? "bg-surface shadow-sm" : "text-muted")}>{t === "login" ? "Sign in" : "Create account"}</button>)}
        </div>
        <form onSubmit={submit} className="space-y-3">
          <Field label="Email" htmlFor="email"><input id="email" className={inputClass} type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Password" htmlFor="password" hint={tab === "register" ? "At least 10 characters. Stored only as a salted hash." : undefined}><input id="password" className={inputClass} type="password" autoComplete={tab === "login" ? "current-password" : "new-password"} required minLength={tab === "register" ? 10 : 1} maxLength={200} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          {tab === "register" && (
            <>
              <Field label="Display name (optional)" htmlFor="dn"><input id="dn" className={inputClass} maxLength={80} autoComplete="nickname" value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} /></Field>
              <fieldset><legend className="mb-1 text-sm font-medium">I want to</legend>
                {[["registered_learner", "Learn and share", "Save progress and publish collections of public pages."], ["organization_assessment_user", "Save private assessments", "Everything above, plus private self-assessments."]].map(([v, l, h]) => (
                  <label key={v} className={cx("mb-1.5 flex cursor-pointer items-start gap-2.5 rounded-md border px-3 py-2 text-sm", form.purpose === v ? "border-accent bg-accent-soft" : "border-line")}><input type="radio" className="mt-1" name="purpose" checked={form.purpose === v} onChange={() => setForm({ ...form, purpose: v })} /><span><span className="font-medium">{l}</span><span className="block text-xs text-muted">{h}</span></span></label>
                ))}
              </fieldset>
            </>
          )}
          {error && <p role="alert" className="rounded-md bg-danger-soft p-2 text-sm text-danger">{error}</p>}
          <Button type="submit" variant="primary" disabled={busy} className="w-full">{busy ? "Please wait…" : tab === "login" ? "Sign in" : "Create account"}</Button>
        </form>
      </Card>
      <div className="space-y-4">
        <Callout title="You may not need an account">Reading, search, courses, labs, the assistant and a guest self-assessment all work without signing in. This is not a government account.</Callout>
        <Card>
          <h2 className="text-base font-semibold">What an account stores</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-muted">
            <li>Your email address, optional display name and a salted password hash</li>
            <li>Assessments you choose to save: visible only to you, never ranked or searched</li>
            <li>Learning progress, visible only to you</li>
            <li>Collections you publish, which anyone with the link can read</li>
          </ul>
          <p className="mt-2 text-sm"><Link className="link" href="/methodology#privacy">Privacy details</Link></p>
        </Card>
      </div>
    </div>
  );
}
