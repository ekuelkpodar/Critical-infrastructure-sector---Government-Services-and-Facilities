// Server-side data access. Client components use `useApi` from ./client.
const BASE = process.env.ATLAS_API_URL ?? "http://127.0.0.1:8000";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export async function api<T = any>(path: string, init?: RequestInit & { revalidate?: number }): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE}/api/v1${path}`, { ...init, next: { revalidate: init?.revalidate ?? 30 } });
  } catch {
    throw new ApiError(503, "The Atlas data service is not reachable. Start it with `pnpm dev:api`.");
  }
  if (!res.ok) throw new ApiError(res.status, res.status === 404 ? "Not found" : `The data service returned ${res.status}`);
  return res.json() as Promise<T>;
}

export async function apiOrNull<T = any>(path: string): Promise<T | null> {
  try { return await api<T>(path); } catch (e) { if (e instanceof ApiError && e.status === 404) return null; throw e; }
}

export const SITE = { name: "Chemical Intelligence Atlas", org: "Applied Insight", tagline: "Understanding, Visualizing and Protecting America's Chemical Critical Infrastructure",
  url: process.env.ATLAS_PUBLIC_URL ?? "http://localhost:3000" };
