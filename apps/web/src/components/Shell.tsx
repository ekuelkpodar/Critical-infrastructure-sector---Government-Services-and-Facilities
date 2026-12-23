"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bookmark, ChevronDown, Menu, Moon, PanelLeftClose, PanelLeftOpen, Search, Sun, UserRound, X } from "lucide-react";
import { cx } from "@atlas/ui";
import { EXTRA_LINKS, NAV, findModule } from "@/lib/nav";
import { CommandPalette } from "./CommandPalette";
import { Icon } from "./Icon";
import { useApp } from "./Providers";

export function Shell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const app = useApp();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // Until hydration completes, render the same markup the server sent (light theme, signed out).
  const theme = mounted ? app.theme : "light";
  const me = mounted ? app.me : null;
  const toggleTheme = app.toggleTheme;
  const [palette, setPalette] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [rail, setRail] = useState(false);
  const active = findModule(pathname);
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({});
  useEffect(() => {
    try { setRail(localStorage.getItem("atlas.rail") === "1"); setOpenGroups(JSON.parse(localStorage.getItem("atlas.nav") ?? "{}")); } catch {}
  }, []);
  useEffect(() => { setDrawer(false); }, [pathname]);
  const isOpen = (key: string) => openGroups[key] ?? (active ? active.group.key === key : key === "explore");
  const toggleGroup = (key: string) => setOpenGroups((s) => { const next = { ...s, [key]: !isOpen(key) }; try { localStorage.setItem("atlas.nav", JSON.stringify(next)); } catch {} return next; });
  const toggleRail = () => setRail((r) => { try { localStorage.setItem("atlas.rail", r ? "0" : "1"); } catch {} return !r; });

  const nav = (compact: boolean) => (
    <nav aria-label="Primary" className="flex h-full flex-col bg-nav text-nav-fg">
      <div className={cx("flex h-14 shrink-0 items-center gap-2 border-b border-white/10", compact ? "justify-center px-2" : "px-4")}>
        <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded" aria-label="Chemical Intelligence Atlas home">
          <span aria-hidden className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-[#1c7c6c] text-sm font-bold text-white">Ci</span>
          {!compact && <span className="min-w-0 leading-tight"><span className="block truncate text-sm font-semibold text-white">Chemical Intelligence Atlas</span><span className="block truncate text-[11px] text-nav-muted">Applied Insight · Sector 01 of 16</span></span>}
        </Link>
      </div>
      <div className="flex-1 overflow-y-auto px-2 py-3">
        {NAV.map((g) => (
          <div key={g.key} className="mb-1">
            {!compact && (
              <button type="button" onClick={() => toggleGroup(g.key)} aria-expanded={isOpen(g.key)} aria-controls={`nav-${g.key}`}
                className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-nav-muted hover:text-white">
                {g.title}<ChevronDown size={14} aria-hidden className={cx("transition-transform", !isOpen(g.key) && "-rotate-90")} />
              </button>
            )}
            {(compact || isOpen(g.key)) && (
              <ul id={`nav-${g.key}`} className={cx(compact && "mb-2 border-b border-white/10 pb-2")}>
                {g.modules.map((m) => {
                  const on = active?.module.href === m.href;
                  return (
                    <li key={m.href}>
                      <Link href={m.href} aria-current={on ? "page" : undefined} title={compact ? m.title : undefined}
                        className={cx("flex items-center gap-2.5 rounded-md text-sm", compact ? "justify-center p-2" : "px-2 py-1.5", on ? "bg-nav-2 font-medium text-white" : "text-nav-fg/85 hover:bg-white/5 hover:text-white")}>
                        <Icon name={m.icon} className={cx("shrink-0", on ? "text-[#5fd3bd]" : "text-nav-muted")} />
                        {compact ? <span className="sr-only">{m.title}</span> : <span className="truncate">{m.title}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
        <div className="mt-3 border-t border-white/10 pt-3">
          {!compact && <p className="px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-nav-muted">Tools</p>}
          <ul>
            {EXTRA_LINKS.map((m) => {
              const on = pathname === m.href || pathname.startsWith(m.href + "/");
              return (
                <li key={m.href}><Link href={m.href} aria-current={on ? "page" : undefined} title={compact ? m.title : undefined}
                  className={cx("flex items-center gap-2.5 rounded-md text-sm", compact ? "justify-center p-2" : "px-2 py-1.5", on ? "bg-nav-2 font-medium text-white" : "text-nav-fg/85 hover:bg-white/5 hover:text-white")}>
                  <Icon name={m.icon} className={cx("shrink-0", on ? "text-[#5fd3bd]" : "text-nav-muted")} />{compact ? <span className="sr-only">{m.title}</span> : <span className="truncate">{m.title}</span>}
                </Link></li>
              );
            })}
          </ul>
        </div>
      </div>
      {!compact && <p className="shrink-0 border-t border-white/10 px-4 py-3 text-[11px] leading-snug text-nav-muted">Educational and research use. Aggregated public data and generic examples only.</p>}
    </nav>
  );

  const iconBtn = "grid h-9 w-9 place-items-center rounded-md text-muted hover:bg-surface-2 hover:text-fg";
  return (
    <div className="flex min-h-screen">
      <a href="#main" className="skip-link">Skip to main content</a>
      <aside className={cx("no-print sticky top-0 hidden h-screen shrink-0 lg:block", rail ? "w-14" : "w-64")}>{nav(rail)}</aside>
      {drawer && (
        <div className="no-print fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <button type="button" className="absolute inset-0 bg-black/50" aria-label="Close navigation" onClick={() => setDrawer(false)} />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl">{nav(false)}</div>
          <button type="button" className="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-md bg-surface text-fg" aria-label="Close navigation" onClick={() => setDrawer(false)}><X size={18} aria-hidden /></button>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header role="banner" className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-line bg-surface/95 px-3 backdrop-blur sm:px-5">
          <button type="button" className={cx(iconBtn, "lg:hidden")} aria-label="Open navigation" onClick={() => setDrawer(true)}><Menu size={18} aria-hidden /></button>
          <button type="button" className={cx(iconBtn, "hidden lg:grid")} aria-label={rail ? "Expand navigation" : "Collapse navigation"} aria-pressed={rail} onClick={toggleRail}>{rail ? <PanelLeftOpen size={18} aria-hidden /> : <PanelLeftClose size={18} aria-hidden />}</button>
          <button type="button" onClick={() => setPalette(true)} className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border border-line bg-bg px-3 text-left text-sm text-muted hover:border-accent sm:max-w-md" aria-label="Search the Atlas" aria-keyshortcuts="Control+K Meta+K /">
            <Search size={15} aria-hidden /><span className="truncate">Search the Atlas…</span><kbd className="ml-auto hidden rounded border border-line px-1.5 text-[10px] sm:block">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <Link href="/reports" className={iconBtn} aria-label="Bookmarks and reports" title="Bookmarks and reports"><Bookmark size={18} aria-hidden /></Link>
            <button type="button" className={iconBtn} onClick={toggleTheme} aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"} title="Toggle theme">{theme === "dark" ? <Sun size={18} aria-hidden /> : <Moon size={18} aria-hidden />}</button>
            <Link href="/account" className="flex h-9 items-center gap-1.5 rounded-md px-2 text-sm text-muted hover:bg-surface-2 hover:text-fg" title="Account">
              <UserRound size={18} aria-hidden /><span className="hidden max-w-32 truncate sm:block">{me?.authenticated ? (me.display_name || me.email) : "Sign in"}</span>
            </Link>
          </div>
        </header>
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1400px] flex-1 px-3 py-5 outline-none sm:px-6 sm:py-6">{children}</main>
        <footer className="no-print border-t border-line px-4 py-4 text-xs text-muted sm:px-6">
          <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-5 gap-y-1">
            <span>© Applied Insight · Chemical Intelligence Atlas</span>
            <Link className="hover:underline" href="/data">Data and methodology</Link>
            <Link className="hover:underline" href="/data#disclosure">Disclosure policy</Link>
            <Link className="hover:underline" href="/data#privacy">Privacy</Link>
            <span className="ml-auto">Not legal, safety or compliance advice. Verify against the cited sources.</span>
          </div>
        </footer>
      </div>
      <CommandPalette open={palette} onOpenChange={setPalette} />
    </div>
  );
}
