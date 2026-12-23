"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Search } from "lucide-react";
import { apiGet } from "@/lib/client";
import { EXTRA_LINKS, NAV } from "@/lib/nav";
import { Icon } from "./Icon";

type Hit = { key: string; type_label: string; title: string; summary: string; route: string };

/** Global search and command palette (Ctrl/Cmd+K or "/"). Searches modules locally and Atlas content through the API. */
export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement)?.tagName ?? "") || (e.target as HTMLElement)?.isContentEditable;
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) { e.preventDefault(); onOpenChange(true); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onOpenChange]);

  useEffect(() => {
    if (q.trim().length < 2) { setHits([]); setBusy(false); setError(false); return; }
    setBusy(true);
    const id = setTimeout(() => {
      apiGet<{ results: Hit[] }>(`/search?q=${encodeURIComponent(q.trim())}&limit=12`).then((r) => { setHits(r.results); setError(false); }).catch(() => setError(true)).finally(() => setBusy(false));
    }, 180);
    return () => clearTimeout(id);
  }, [q]);

  const go = (href: string) => { onOpenChange(false); setQ(""); router.push(href); };
  const item = "flex cursor-pointer items-start gap-2.5 rounded-md px-2.5 py-2 text-sm data-[selected=true]:bg-accent-soft";
  return (
    <Command.Dialog open={open} onOpenChange={onOpenChange} label="Search the Atlas" shouldFilter={false}
      className="fixed left-1/2 top-[12vh] z-50 w-[min(640px,calc(100vw-24px))] -translate-x-1/2 overflow-hidden rounded-xl border border-line bg-surface shadow-2xl"
      overlayClassName="fixed inset-0 z-40 bg-black/50">
      <div className="flex items-center gap-2 border-b border-line px-3">
        <Search size={16} className="text-muted" aria-hidden />
        <Command.Input value={q} onValueChange={setQ} placeholder="Search chemicals, industries, controls, regulations, courses…" className="h-12 w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted" />
        <kbd className="rounded border border-line px-1.5 text-[10px] text-muted">Esc</kbd>
      </div>
      <Command.List className="max-h-[56vh] overflow-y-auto p-2">
        {busy && <Command.Loading><p className="px-2.5 py-2 text-sm text-muted">Searching…</p></Command.Loading>}
        {error && <p role="alert" className="px-2.5 py-2 text-sm text-danger">Search is unavailable because the data service did not respond.</p>}
        {q.trim().length >= 2 && !busy && !error && hits.length === 0 && <Command.Empty className="px-2.5 py-6 text-center text-sm text-muted">No results for “{q}”. Try a broader term.</Command.Empty>}
        {hits.length > 0 && (
          <Command.Group heading="Atlas content" className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted">
            {hits.map((h) => (
              <Command.Item key={h.key} value={h.key} onSelect={() => go(h.route)} className={item}>
                <span className="mt-0.5 shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-muted">{h.type_label}</span>
                <span className="min-w-0"><span className="block font-medium">{h.title}</span><span className="line-clamp-1 block text-xs text-muted">{h.summary}</span></span>
              </Command.Item>
            ))}
            <Command.Item value="all-results" onSelect={() => go(`/search?q=${encodeURIComponent(q.trim())}`)} className={item}><Search size={14} className="mt-0.5 text-muted" aria-hidden />See all results for “{q.trim()}”</Command.Item>
          </Command.Group>
        )}
        {NAV.map((g) => {
          const ql = q.trim().toLowerCase();
          const mods = g.modules.filter((m) => !ql || `${m.title} ${m.purpose}`.toLowerCase().includes(ql));
          if (!mods.length) return null;
          return (
            <Command.Group key={g.key} heading={g.title} className="[&_[cmdk-group-heading]]:px-2.5 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:text-muted">
              {mods.map((m) => (
                <Command.Item key={m.href} value={m.href} onSelect={() => go(m.href)} className={item}>
                  <Icon name={m.icon} className="mt-0.5 shrink-0 text-muted" />
                  <span><span className="font-medium">{m.title}</span><span className="ml-2 text-xs text-muted">{m.purpose}</span></span>
                </Command.Item>
              ))}
            </Command.Group>
          );
        })}
        {EXTRA_LINKS.filter((m) => !q.trim() || m.title.toLowerCase().includes(q.trim().toLowerCase())).map((m) => (
          <Command.Item key={m.href} value={m.href} onSelect={() => go(m.href)} className={item}><Icon name={m.icon} className="mt-0.5 shrink-0 text-muted" /><span className="font-medium">{m.title}</span></Command.Item>
        ))}
      </Command.List>
    </Command.Dialog>
  );
}
