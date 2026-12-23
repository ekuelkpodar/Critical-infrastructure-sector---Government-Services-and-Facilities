import type { ObservationRow } from "@atlas/types";
import { api } from "./api";

export type ObsResponse = { count: number; truncated: boolean; rows: ObservationRow[]; provenance: Record<string, any> };
export const getObs = (qs: string) => api<ObsResponse>(`/observations?${qs}`);

/** Group observation rows into chart series keyed by entity (or metric). Null values stay null. */
export function toSeries(rows: ObservationRow[], by: "entity_key" | "metric" = "entity_key", names?: Record<string, string>, order?: string[]) {
  const groups = new Map<string, ObservationRow[]>();
  for (const r of rows) groups.set(r[by], [...(groups.get(r[by]) ?? []), r]);
  const keys = order ? order.filter((k) => groups.has(k)) : [...groups.keys()];
  return keys.map((k, i) => ({ key: k, slot: i, name: names?.[k] ?? (by === "entity_key" ? groups.get(k)![0].entity_label ?? k : k), data: groups.get(k)!.map((r) => [r.period, r.value] as [string, number | null]) }));
}
export const sourceLine = (p: any) => (p ? `${p.source.publisher ?? p.source.name}, ${p.dataset.name} (retrieved ${p.version.retrieved_at})` : undefined);
