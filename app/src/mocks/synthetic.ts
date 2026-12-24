// Synthetic source for demo fixtures. Answers Grafana /api/ds/query request bodies in Grafana's wire
// format. Used only by the fixture recorder, never at runtime: the demo serves recorded JSON files.
import type { DataFrame, DsQueryResponse } from '../core/grafanaClient';

interface DemoResource {
  name: string;
  share: number;
}

interface DemoService {
  name: string;
  versions: [string, number][];
  rps: number;
  errorRatio: number;
  p50Ms: number;
  resources: DemoResource[];
}

export const DEMO_SERVICES: readonly DemoService[] = [
  {
    name: 'api-gateway',
    versions: [
      ['v2.14.0', 0.9],
      ['v2.13.2', 0.1],
    ],
    rps: 412,
    errorRatio: 0.002,
    p50Ms: 38,
    resources: [
      { name: 'GET /api/products', share: 0.45 },
      { name: 'POST /api/cart', share: 0.2 },
      { name: 'GET /api/orders/{id}', share: 0.2 },
      { name: 'POST /api/checkout', share: 0.15 },
    ],
  },
  {
    name: 'auth',
    versions: [['v1.8.3', 1]],
    rps: 120,
    errorRatio: 0.001,
    p50Ms: 9,
    resources: [
      { name: 'POST /token', share: 0.7 },
      { name: 'GET /jwks', share: 0.3 },
    ],
  },
  {
    name: 'catalog',
    versions: [['v3.2.0', 1]],
    rps: 260,
    errorRatio: 0.0008,
    p50Ms: 17,
    resources: [
      { name: 'GET /products', share: 0.8 },
      { name: 'GET /products/{id}', share: 0.2 },
    ],
  },
  {
    name: 'checkout',
    versions: [
      ['v5.0.1', 0.7],
      ['v5.0.0', 0.3],
    ],
    rps: 48,
    errorRatio: 0.039,
    p50Ms: 140,
    resources: [
      { name: 'POST /checkout', share: 0.6 },
      { name: 'GET /checkout/{id}', share: 0.4 },
    ],
  },
  {
    name: 'payments',
    versions: [['v4.11.0', 1]],
    rps: 32,
    errorRatio: 0.062,
    p50Ms: 210,
    resources: [
      { name: 'POST /payments', share: 0.75 },
      { name: 'POST /refunds', share: 0.25 },
    ],
  },
  {
    name: 'inventory',
    versions: [['v1.4.7', 1]],
    rps: 95,
    errorRatio: 0.004,
    p50Ms: 25,
    resources: [
      { name: 'GET /stock/{sku}', share: 0.85 },
      { name: 'PUT /stock/{sku}', share: 0.15 },
    ],
  },
  {
    name: 'notifications',
    versions: [['v0.9.2', 1]],
    rps: 14,
    errorRatio: 0.012,
    p50Ms: 60,
    resources: [{ name: 'POST /notify', share: 1 }],
  },
  {
    name: 'search',
    versions: [
      ['v2.1.0', 0.6],
      ['v2.0.9', 0.4],
    ],
    rps: 180,
    errorRatio: 0.003,
    p50Ms: 44,
    resources: [{ name: 'GET /search', share: 1 }],
  },
];

/** Demo service graph (Tempo connection_type: unset, database, messaging_system, virtual_node). */
interface DemoEdge {
  client: string;
  server: string;
  connectionType?: string;
  rps: number;
  errorRatio: number;
  p95Ms: number;
}

export const DEMO_EDGES: readonly DemoEdge[] = [
  { client: 'user', server: 'api-gateway', connectionType: 'virtual_node', rps: 412, errorRatio: 0.002, p95Ms: 120 },
  { client: 'api-gateway', server: 'auth', rps: 120, errorRatio: 0.001, p95Ms: 24 },
  { client: 'api-gateway', server: 'catalog', rps: 185, errorRatio: 0.0008, p95Ms: 46 },
  { client: 'api-gateway', server: 'checkout', rps: 48, errorRatio: 0.039, p95Ms: 380 },
  { client: 'api-gateway', server: 'search', rps: 180, errorRatio: 0.003, p95Ms: 118 },
  { client: 'catalog', server: 'postgres', connectionType: 'database', rps: 210, errorRatio: 0, p95Ms: 6 },
  { client: 'checkout', server: 'payments', rps: 32, errorRatio: 0.062, p95Ms: 560 },
  { client: 'checkout', server: 'inventory', rps: 95, errorRatio: 0.004, p95Ms: 64 },
  { client: 'checkout', server: 'postgres', connectionType: 'database', rps: 70, errorRatio: 0.001, p95Ms: 9 },
  {
    client: 'checkout',
    server: 'notifications',
    connectionType: 'messaging_system',
    rps: 14,
    errorRatio: 0,
    p95Ms: 31,
  },
  { client: 'payments', server: 'stripe', connectionType: 'virtual_node', rps: 32, errorRatio: 0.05, p95Ms: 420 },
  { client: 'payments', server: 'postgres', connectionType: 'database', rps: 40, errorRatio: 0, p95Ms: 11 },
  { client: 'inventory', server: 'redis', connectionType: 'database', rps: 160, errorRatio: 0, p95Ms: 2 },
  { client: 'search', server: 'opensearch', connectionType: 'database', rps: 180, errorRatio: 0.002, p95Ms: 38 },
];

/** Metric names the demo stack has, as grafana/otel-lgtm's Tempo writes them. */
const DEMO_METRIC_NAMES = [
  'traces_spanmetrics_calls_total',
  'traces_spanmetrics_latency',
  'traces_service_graph_request_total',
];

/** Deterministic wobble in [-1, 1] per series and time. */
function wobble(seed: string, t: number): number {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0;
  const x = t / 600_000 + (h % 1000);
  return 0.6 * Math.sin(x) + 0.3 * Math.sin(x * 2.7 + h) + 0.1 * Math.sin(x * 7.3);
}

const MeasureKind = { REQUESTS: 'REQUESTS', ERRORS: 'ERRORS', LATENCY: 'LATENCY' } as const;
type MeasureKind = (typeof MeasureKind)[keyof typeof MeasureKind];

interface Measure {
  kind: MeasureKind;
  quantile: number;
}

function measureOf(expr: string): Measure {
  const q = /histogram_quantile\(([\d.]+)/.exec(expr);
  if (q) return { kind: MeasureKind.LATENCY, quantile: Number(q[1]) };
  return { kind: expr.includes('STATUS_CODE_ERROR') ? MeasureKind.ERRORS : MeasureKind.REQUESTS, quantile: 0 };
}

function valueAt(m: Measure, svc: DemoService, share: number, seed: string, t: number): number {
  const w = wobble(seed, t);
  const rps = svc.rps * share * (1 + 0.15 * w);
  if (m.kind === MeasureKind.REQUESTS) return rps;
  if (m.kind === MeasureKind.ERRORS) return rps * svc.errorRatio * (1 + 0.6 * wobble(`${seed}e`, t));
  const tail = m.quantile >= 0.99 ? 4.5 : m.quantile >= 0.95 ? 2.6 : 1;
  return svc.p50Ms * tail * (1 + 0.2 * w);
}

/** A frame shaped like Grafana's Prometheus data source output (time field + labelled number field). */
function frame(refId: string, labels: Record<string, string>, times: number[], values: number[]): DataFrame {
  return {
    schema: {
      refId,
      meta: { type: 'timeseries-multi', typeVersion: [0, 1] },
      fields: [
        { name: 'Time', type: 'time', typeInfo: { frame: 'time.Time' }, config: { interval: 60_000 } },
        { name: 'Value', type: 'number', typeInfo: { frame: 'float64' }, labels, config: {} },
      ],
    },
    data: { values: [times, values] },
  };
}

interface Query {
  refId: string;
  expr?: string;
  range?: unknown;
  intervalMs?: number;
}

function serviceGraph(q: Query, expr: string, times: number[]): DataFrame[] {
  const client = /client="([^"]+)"/.exec(expr)?.[1];
  const server = /server="([^"]+)"/.exec(expr)?.[1];
  const other = client !== undefined ? 'server' : 'client';
  return DEMO_EDGES.filter(
    (e) => (client === undefined || e.client === client) && (server === undefined || e.server === server),
  ).map((e) => {
    const seed = `${e.client}>${e.server}`;
    const labels: Record<string, string> = { [other]: other === 'server' ? e.server : e.client };
    if (e.connectionType !== undefined) labels['connection_type'] = e.connectionType;
    const value = (t: number) => {
      const w = wobble(seed, t);
      if (expr.includes('histogram_quantile')) return e.p95Ms * (1 + 0.2 * w);
      const rps = e.rps * (1 + 0.15 * w);
      return expr.includes('failed_total') ? rps * e.errorRatio : rps;
    };
    return frame(q.refId, labels, times, times.map(value));
  });
}

function answer(q: Query, fromMs: number, toMs: number): DataFrame[] {
  const expr = q.expr ?? '';
  if (expr.includes('__name__=~')) {
    return DEMO_METRIC_NAMES.map((name) => frame(q.refId, { __name__: name }, [toMs], [DEMO_SERVICES.length]));
  }
  const measure = measureOf(expr);
  const by = (/by \(([\w, ]+)\)/.exec(expr)?.[1] ?? 'service').split(',').map((l) => l.trim());
  const only = /service="([^"]+)"/.exec(expr)?.[1];
  const step = q.intervalMs ?? 60_000;
  const times =
    q.range === true
      ? Array.from({ length: Math.min(200, Math.floor((toMs - fromMs) / step) + 1) }, (_, i) => fromMs + i * step)
      : [toMs];
  if (expr.includes('traces_service_graph')) return serviceGraph(q, expr, times);

  return DEMO_SERVICES.filter((s) => only === undefined || s.name === only).flatMap((svc) => {
    const groups: { labels: Record<string, string>; share: number; seed: string }[] = by.includes('span_name')
      ? svc.resources.map((r) => ({ labels: { span_name: r.name }, share: r.share, seed: svc.name + r.name }))
      : by.includes('service_version')
        ? svc.versions.map(([v, share]) => ({
            labels: { service: svc.name, service_version: v },
            share,
            seed: svc.name + v,
          }))
        : [{ labels: { service: svc.name }, share: 1, seed: svc.name }];
    return groups.map((g) =>
      frame(
        q.refId,
        g.labels,
        times,
        times.map((t) => valueAt(measure, svc, g.share, g.seed, t)),
      ),
    );
  });
}

/** Answer a full /api/ds/query request body the way Grafana does (status per refId). */
export function syntheticQuery(body: { from: string; to: string; queries: Query[] }): DsQueryResponse {
  const results: DsQueryResponse['results'] = {};
  for (const q of body.queries) {
    results[q.refId] = { status: 200, frames: answer(q, Number(body.from), Number(body.to)) };
  }
  return { results };
}
