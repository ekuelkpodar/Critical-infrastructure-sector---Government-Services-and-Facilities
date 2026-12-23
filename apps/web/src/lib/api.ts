// Server-side data access. Client components use `useApi` from ./client.
import { headers } from "next/headers";

/** Pass the visitor's address on. The API believes it only when ATLAS_TRUSTED_PROXIES names this server. */
async function visitor(): Promise<Record<string, string>> {
  const xff = (await headers()).get("x-forwarded-for");
  return xff ? { "x-forwarded-for": xff } : {};
}
const BASE = process.env.ATLAS_API_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

/** Always read live: a retracted record must disappear from every page at once, so nothing is kept in the Next.js data cache. */
export async function api<T = any>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/v1${path}`, { headers: await visitor(), cache: "no-store" });
  } catch {
    throw new ApiError(503, "The Atlas data service is not reachable. Start it with `pnpm dev:api`.");
  }
  if (!res.ok) throw new ApiError(res.status, res.status === 404 ? "Not found" : `The data service returned ${res.status}`);
  return res.json() as Promise<T>;
}

export async function apiOrNull<T = any>(path: string): Promise<T | null> {
  try { return await api<T>(path); } catch (e) { if (e instanceof ApiError && e.status === 404) return null; throw e; }
}

export const SITE = {
  name: "Government Services and Facilities Intelligence Atlas", short: "Public Services Atlas", org: "Applied Insight",
  tagline: "How public services reach people, how government facilities support them, and how communities maintain continuity",
  url: process.env.ATLAS_PUBLIC_URL ?? "http://localhost:3000",
};
