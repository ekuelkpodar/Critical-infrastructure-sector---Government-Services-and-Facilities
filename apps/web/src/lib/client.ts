"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export type ApiState<T> = { data: T | null; error: string | null; loading: boolean; reload: () => void };

async function parse(res: Response) {
  if (res.ok) return res.json();
  let detail = `Request failed (${res.status})`;
  try { const j = await res.json(); if (typeof j.detail === "string") detail = j.detail; else if (Array.isArray(j.detail)) detail = j.detail.map((d: any) => d.message ?? d.msg).join("; "); } catch {}
  const err = new Error(detail) as Error & { status?: number };
  err.status = res.status;
  throw err;
}

export function csrf(): string { try { return sessionStorage.getItem("atlas.csrf") ?? ""; } catch { return ""; } }

export async function apiGet<T = any>(path: string): Promise<T> {
  return parse(await fetch(`/api/v1${path}`, { credentials: "same-origin" }));
}

export async function apiSend<T = any>(method: "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  return parse(await fetch(`/api/v1${path}`, { method, credentials: "same-origin",
    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf() }, body: body === undefined ? undefined : JSON.stringify(body) }));
}

/** Fetch on the client with loading / error / empty states. Pass null to skip. */
export function useApi<T = any>(path: string | null): ApiState<T> {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: !!path });
  const [tick, setTick] = useState(0);
  const seq = useRef(0);
  useEffect(() => {
    if (!path) { setState({ data: null, error: null, loading: false }); return; }
    const id = ++seq.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    apiGet<T>(path).then((data) => { if (id === seq.current) setState({ data, error: null, loading: false }); })
      .catch((e) => { if (id === seq.current) setState({ data: null, error: e.message, loading: false }); });
  }, [path, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

/** localStorage-backed state for guest features (bookmarks, course progress, guest assessment). */
export function useLocal<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    try { const raw = localStorage.getItem(key); if (raw) setValue(JSON.parse(raw)); } catch {}
    setReady(true);
    const on = (e: StorageEvent) => { if (e.key === key && e.newValue) { try { setValue(JSON.parse(e.newValue)); } catch {} } };
    window.addEventListener("storage", on);
    return () => window.removeEventListener("storage", on);
  }, [key]);
  const set = useCallback((v: T | ((p: T) => T)) => {
    setValue((prev) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(prev) : v;
      try { localStorage.setItem(key, JSON.stringify(next)); window.dispatchEvent(new StorageEvent("storage", { key, newValue: JSON.stringify(next) })); } catch {}
      return next;
    });
  }, [key]);
  return [value, set, ready];
}

export type Bookmark = { path: string; title: string; added: string };
export const BOOKMARKS_KEY = "atlas.bookmarks";
