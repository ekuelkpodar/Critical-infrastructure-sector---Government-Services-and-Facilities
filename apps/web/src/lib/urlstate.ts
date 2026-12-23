"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

/**
 * View state kept in the query string, so every view has a reproducible, shareable URL.
 * The change shows at once and the address follows without a server round trip.
 */
export function useUrlState<T extends Record<string, string>>(defaults: T): [T, (patch: Partial<T>) => void] {
  const url = useSearchParams().toString();
  const pathname = usePathname();
  const [draft, setDraft] = useState<string | null>(null);
  const latest = useRef(url);
  useEffect(() => { latest.current = url; setDraft(null); }, [url]);
  const key = draft ?? url;
  const state = useMemo(() => {
    const params = new URLSearchParams(key);
    const out: Record<string, string> = { ...defaults };
    for (const k of Object.keys(defaults)) { const v = params.get(k); if (v !== null) out[k] = v; }
    return out as T;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback((patch: Partial<T>) => {
    const next = new URLSearchParams(latest.current);
    for (const [k, v] of Object.entries(patch)) { if (v === undefined || v === "" || v === defaults[k]) next.delete(k); else next.set(k, v as string); }
    const qs = next.toString();
    if (qs === latest.current) return;
    latest.current = qs;
    setDraft(qs);
    window.history.replaceState(null, "", `${qs ? `${pathname}?${qs}` : pathname}${window.location.hash}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return [state, set];
}
