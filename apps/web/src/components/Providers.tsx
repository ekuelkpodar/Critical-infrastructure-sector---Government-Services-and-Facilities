"use client";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { apiGet, apiSend } from "@/lib/client";

export type Me = { authenticated: boolean; role: string; id?: number; email?: string; display_name?: string | null; csrf_token?: string | null };
type Ctx = { me: Me | null; setMe: (m: Me) => void; refresh: () => Promise<void>; logout: () => Promise<void>; theme: "light" | "dark"; toggleTheme: () => void };
const AppContext = createContext<Ctx>({ me: null, setMe: () => {}, refresh: async () => {}, logout: async () => {}, theme: "light", toggleTheme: () => {} });
export const useApp = () => useContext(AppContext);

function remember(m: Me) { try { if (m.csrf_token) sessionStorage.setItem("atlas.csrf", m.csrf_token); else sessionStorage.removeItem("atlas.csrf"); } catch {} }

export function Providers({ children }: { children: ReactNode }) {
  const [me, setMeState] = useState<Me | null>(null);
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const setMe = useCallback((m: Me) => { remember(m); setMeState(m); }, []);
  const refresh = useCallback(async () => {
    try { setMe(await apiGet<Me>("/auth/me")); } catch { setMeState({ authenticated: false, role: "public" }); }
  }, [setMe]);
  const logout = useCallback(async () => { try { await apiSend("POST", "/auth/logout"); } finally { setMe({ authenticated: false, role: "public" }); } }, [setMe]);
  useEffect(() => { refresh(); setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light"); }, [refresh]);
  const toggleTheme = useCallback(() => {
    setTheme((t) => {
      const next = t === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      try { localStorage.setItem("atlas.theme", next); } catch {}
      return next;
    });
  }, []);
  return <AppContext.Provider value={{ me, setMe, refresh, logout, theme, toggleTheme }}>{children}</AppContext.Provider>;
}
