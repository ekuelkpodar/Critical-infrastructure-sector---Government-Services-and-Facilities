// Shared data contracts between the API (Pydantic / SQLAlchemy) and the web application.
// Request bodies and paths are generated from OpenAPI into ./openapi.d.ts (`pnpm types:generate`);
// the response shapes below mirror the JSON the API returns.

export type Classification = "public_educational" | "public_statistical" | "synthetic" | "private_organizational" | "restricted" | "rejected";
export type SuppressionStatus = "none" | "suppressed_by_source" | "suppressed_by_platform" | "not_available" | "not_reported" | "not_applicable" | "unreliable";

export interface SourceRef { slug: string; name: string; publisher: string | null; url: string | null; license?: string | null }

export interface MetricInfo { slug: string; name: string; definition: string; unit: string; domain: string; methodology: string | null; limitations: string | null; universe?: string | null; additive?: boolean }

export interface Provenance {
  metric: MetricInfo;
  source: SourceRef;
  dataset: { slug: string; name: string; methodology: string | null; limitations: string | null; coverage: string | null; update_frequency: string | null };
  version: { id: number; label: string; retrieved_at: string; last_verified: string | null; status?: string; checksum?: string | null; transformation_version?: string };
}

/** One statistical observation with complete provenance. `value: null` means missing, never zero. */
export interface Observation extends Provenance {
  id: number;
  value: number | null;
  unit: string;
  period: string;
  period_type: "calendar_year" | "fiscal_year" | "school_year" | "academic_year" | "election_cycle" | (string & {});
  entity: { type: string; key: string; label: string | null };
  region: { code: string; name: string; level: "nation" | "region" | "state" | "territory" | null };
  suppression_status: SuppressionStatus;
  quality_flag: string | null;
  coverage: string | null;
  note: string | null;
  verification_status: string;
  estimate_status?: string | null; numerator?: number | null; denominator?: number | null; transformation?: string | null;
}

export interface ObservationRow {
  metric: string; entity_key: string; entity_label: string | null; region: string; region_name: string; period: string;
  value: number | null; unit: string; suppression_status: SuppressionStatus; quality_flag: string | null; dataset: string; version: string;
}

export interface Kpi { id: string; label: string; group: string; note: string | null; observation: Observation }

export interface ContentListItem {
  slug: string; name: string; category: string | null; summary: string | null; route: string; classification: Classification; last_verified: string | null; key?: string; review_state?: string; topics?: string[];
  [extra: string]: unknown;
}
export interface ContentList { type: string; label: string; count: number; categories: { name: string; count: number }[]; items: ContentListItem[] }

export interface RelatedEntity { key: string; label: string; type: string; route: string | null; rel: string; direction: "in" | "out"; confidence: string }

export interface ContentDetail extends ContentListItem {
  key: string; type: string; type_label: string; layers?: Record<string, string[]> | null;
  details: Record<string, string | string[] | unknown>;
  sources: SourceRef[];
  related: RelatedEntity[];
}

export interface GraphNode { key: string; type: string; label: string; route: string | null; classification: Classification; summary?: string | null }
export interface GraphEdge { assertion?: string; id: number; source: string; target: string; rel: string; confidence: string; verification_status: string }
export interface GraphPayload {
  nodes: GraphNode[]; edges: GraphEdge[]; truncated: boolean; highlight: string[];
  meta: { types: Record<string, number>; rels: Record<string, number>; total_nodes: number; total_edges: number; guided_paths: { slug: string; title: string; description: string }[] };
  path: { slug: string; title: string; description: string; keys: string[] } | null;
}

export interface AtlasRow { code: string; abbrev: string; name: string; level?: string; value: number | null; suppression_status: SuppressionStatus; quality_flag: string | null; detail: string | null }

export interface SimulationParam { name: string; title: string; type: "integer" | "number"; default: number; min: number; max: number; step: number; lever: boolean }
export interface Band { mean: number[]; p5?: number[]; p50?: number[]; p95?: number[] }
export interface SimulationModel { slug: string; name: string; summary: string; model_version: string; parameters: SimulationParam[]; example_intervention: Record<string, number>; details: { question: string; assumptions: string[]; limits: string[] } }
export interface SimulationResult {
  model: string; model_version: string; seed: number; mode: string; trials: number; params: Record<string, number>; synthetic: true; notice: string; formula: string; explain: string[]; percentile_note: string | null;
  time: number[]; time_label?: string; series: Record<string, Band>; summary: Record<string, unknown>;
  headline: { label: string; value: number | null; unit: string }; units: string;
}
