"use client";
import { useEffect, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Bookmark, BookmarkCheck, Check, Link2, Printer, Quote } from "lucide-react";
import { buttonClass } from "@atlas/ui";
import { localPath } from "@/lib/nav";
import { BOOKMARKS_KEY, type Bookmark as B, useLocal } from "@/lib/client";

/** Bookmark (stored in this browser), copy a reproducible link, copy a citation, print / save as PDF. */
export function PageActions({ title, path }: { title: string; path?: string }) {
  const pathname = localPath(usePathname());
  const params = useSearchParams();
  const current = path ?? (params.toString() ? `${pathname}?${params}` : pathname);
  const [bookmarks, setBookmarks] = useLocal<B[]>(BOOKMARKS_KEY, []);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => { if (!done) return; const t = setTimeout(() => setDone(null), 1800); return () => clearTimeout(t); }, [done]);
  const saved = bookmarks.some((b) => b.path === current);
  const copy = async (what: string, text: string) => { try { await navigator.clipboard.writeText(text); setDone(what); } catch { setDone("failed"); } };
  const url = () => `${window.location.origin}${current}`;
  const cite = () => `Applied Insight. “${title}.” Government Services and Facilities Intelligence Atlas. ${url()} (accessed ${new Date().toISOString().slice(0, 10)}). Underlying sources are listed on the page.`;
  const cls = buttonClass("secondary", "sm");
  return (
    <div className="no-print flex flex-wrap items-center gap-1.5">
      <button type="button" className={cls} aria-pressed={saved} onClick={() => setBookmarks((bs) => saved ? bs.filter((b) => b.path !== current) : [{ path: current, title, added: new Date().toISOString() }, ...bs].slice(0, 200))}>
        {saved ? <BookmarkCheck size={14} aria-hidden /> : <Bookmark size={14} aria-hidden />}{saved ? "Saved" : "Save"}
      </button>
      <button type="button" className={cls} onClick={() => copy("link", url())}>{done === "link" ? <Check size={14} aria-hidden /> : <Link2 size={14} aria-hidden />}{done === "link" ? "Copied" : "Copy link"}</button>
      <button type="button" className={cls} onClick={() => copy("cite", cite())}>{done === "cite" ? <Check size={14} aria-hidden /> : <Quote size={14} aria-hidden />}{done === "cite" ? "Copied" : "Cite"}</button>
      <button type="button" className={cls} onClick={() => window.print()}><Printer size={14} aria-hidden />Print / PDF</button>
      <span role="status" aria-live="polite" className="sr-only">{done === "failed" ? "Copy failed" : done ? "Copied to clipboard" : ""}</span>
    </div>
  );
}
