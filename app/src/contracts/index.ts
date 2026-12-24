// Contracts: the one formal definition of every concept the app exchanges.
// Rules: no booleans (checked by scripts/check.mjs). Enums are const objects with a union type,
// because the build uses erasableSyntaxOnly (TypeScript `enum` is not erasable).

/** One telemetry type. */
export const Signal = {
  METRIC: 'METRIC',
  LOG: 'LOG',
  TRACE: 'TRACE',
  PROFILE: 'PROFILE',
} as const;
export type Signal = (typeof Signal)[keyof typeof Signal];

/** How the app gets its data. */
export const BackendMode = {
  GRAFANA: 'GRAFANA',
  DEMO: 'DEMO',
} as const;
export type BackendMode = (typeof BackendMode)[keyof typeof BackendMode];

/** Health roll-up for a service. */
export const HealthState = {
  OK: 'OK',
  WARNING: 'WARNING',
  CRITICAL: 'CRITICAL',
  NO_DATA: 'NO_DATA',
} as const;
export type HealthState = (typeof HealthState)[keyof typeof HealthState];

/** The identity attached to every signal. */
export interface Identity {
  service: string;
  environment: string;
  version?: string;
}

/** A [from, to] range in epoch milliseconds. */
export interface TimeWindow {
  fromMs: number;
  toMs: number;
}

/** Grafana data source uids, one per signal. */
export interface DataSourceUids {
  metrics: string;
  logs: string;
  traces: string;
  profiles: string;
}

/** Minimal branding: a product name and an optional logo. */
export interface Branding {
  productName: string;
  logoUrl?: string;
}

/** Runtime configuration, loaded from config.json at startup. */
export interface AppConfig {
  branding: Branding;
  backendMode: BackendMode;
  grafanaBaseUrl: string;
  environment: string;
  dataSources: DataSourceUids;
}

/** One catalog row: RED over the selected time window. */
export interface ServiceSummary {
  identity: Identity;
  requestsPerSecond: number;
  errorRatePercent: number;
  p95LatencyMs: number;
  health: HealthState;
  /** Requests per second over the window, oldest first, for sparklines. */
  requestsTrend: number[];
  /** Version with the most traffic in the window, if span metrics carry service_version. */
  version?: string;
}

/** One resource (span name) of a service, RED over the window. */
export interface ResourceSummary {
  name: string;
  requestsPerSecond: number;
  errorRatePercent: number;
  p95LatencyMs: number;
}

/** One point of a service's RED timeline. */
export interface TimelinePoint {
  timeMs: number;
  requests: number;
  errors: number;
  p50Ms: number;
  p95Ms: number;
  p99Ms: number;
}

/** Everything the service page shows. */
export interface ServiceDetail {
  identity: Identity;
  health: HealthState;
  requestsPerSecond: number;
  errorRatePercent: number;
  p95LatencyMs: number;
  timeline: TimelinePoint[];
  resources: ResourceSummary[];
}

/** Sort direction for tables. */
export const SortDirection = { ASC: 'ASC', DESC: 'DESC' } as const;
export type SortDirection = (typeof SortDirection)[keyof typeof SortDirection];

/** Component kind of a service. */
export const ServiceType = {
  WEB: 'WEB',
  RPC: 'RPC',
  DATABASE: 'DATABASE',
  QUEUE: 'QUEUE',
  CACHE: 'CACHE',
  WORKER: 'WORKER',
  FRONTEND: 'FRONTEND',
} as const;
export type ServiceType = (typeof ServiceType)[keyof typeof ServiceType];

/** Business criticality. */
export const Tier = { TIER_1: 'TIER_1', TIER_2: 'TIER_2', TIER_3: 'TIER_3' } as const;
export type Tier = (typeof Tier)[keyof typeof Tier];

/** Ownership metadata from catalog.json. */
export interface EntityDefinition {
  service: string;
  team?: string;
  type?: ServiceType;
  tier?: Tier;
  description?: string;
  repository?: string;
  runbook?: string;
  onCall?: string;
}

/** Result of reading catalog.json: valid entries plus readable problems. */
export interface EntityCatalog {
  entities: EntityDefinition[];
  problems: string[];
}

/** Where span metrics come from. */
export const MetricsSource = { TEMPO: 'TEMPO', OTEL_COLLECTOR: 'OTEL_COLLECTOR', NONE: 'NONE' } as const;
export type MetricsSource = (typeof MetricsSource)[keyof typeof MetricsSource];

/** Prometheus native histograms or classic `_bucket` series. */
export const HistogramKind = { NATIVE: 'NATIVE', CLASSIC: 'CLASSIC' } as const;
export type HistogramKind = (typeof HistogramKind)[keyof typeof HistogramKind];

export const Presence = { PRESENT: 'PRESENT', ABSENT: 'ABSENT' } as const;
export type Presence = (typeof Presence)[keyof typeof Presence];

/** What the detection query found. Every span metric query is built from this. */
export interface MetricsProfile {
  source: MetricsSource;
  callsMetric: string;
  /** Histogram base name, without `_bucket`. */
  latencyMetric: string;
  histogram: HistogramKind;
  /** Multiply the histogram's unit by this to get milliseconds. */
  latencyToMs: number;
  serviceLabel: string;
  serviceGraph: Presence;
}

/** Kind of a service graph edge's other end, from Tempo's connection_type. */
export const DependencyKind = {
  SERVICE: 'SERVICE',
  DATABASE: 'DATABASE',
  MESSAGING: 'MESSAGING',
  EXTERNAL: 'EXTERNAL',
} as const;
export type DependencyKind = (typeof DependencyKind)[keyof typeof DependencyKind];

export const EdgeDirection = { DOWNSTREAM: 'DOWNSTREAM', UPSTREAM: 'UPSTREAM' } as const;
export type EdgeDirection = (typeof EdgeDirection)[keyof typeof EdgeDirection];

export interface DependencySummary {
  name: string;
  kind: DependencyKind;
  direction: EdgeDirection;
  requestsPerSecond: number;
  errorRatePercent: number;
  p95LatencyMs: number;
}

/** Status of a span: OpenTelemetry's status code 0, 1, 2. */
export const SpanStatus = { UNSET: 'UNSET', OK: 'OK', ERROR: 'ERROR' } as const;
export type SpanStatus = (typeof SpanStatus)[keyof typeof SpanStatus];

/** Whether Tempo returned the whole trace or only part of it (Grafana's `partial` frame meta). */
export const Completeness = { COMPLETE: 'COMPLETE', PARTIAL: 'PARTIAL' } as const;
export type Completeness = (typeof Completeness)[keyof typeof Completeness];

/** One attribute of a span or of its resource, as Tempo returns it. */
export interface Attribute {
  key: string;
  value: string;
}

/** One span of a trace, in tree order (parents before children, siblings by start time). */
export interface Span {
  spanId: string;
  /** Undefined for a root span, or when the parent is not in the trace Tempo returned. */
  parentSpanId: string | undefined;
  service: string;
  name: string;
  kind: string;
  status: SpanStatus;
  statusMessage: string;
  startMs: number;
  durationMs: number;
  /** Nesting level in the tree, 0 for roots. */
  depth: number;
  attributes: Attribute[];
  resource: Attribute[];
}

/** A whole trace. */
export interface Trace {
  traceId: string;
  startMs: number;
  durationMs: number;
  rootService: string;
  rootName: string;
  services: string[];
  spans: Span[];
  completeness: Completeness;
}

/** One trace in a search result. */
export interface TraceSummary {
  traceId: string;
  startMs: number;
  durationMs: number;
  rootService: string;
  rootName: string;
}
