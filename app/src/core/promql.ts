// PromQL builders over span metrics and service graph metrics, from the detected profile.
import { HistogramKind, type MetricsProfile } from '../contracts';

/** Escape a value for a PromQL double-quoted label matcher. */
export function escapePromQl(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n');
}

const SERVER = 'span_kind="SPAN_KIND_SERVER"';
const ERROR = 'status_code="STATUS_CODE_ERROR"';

function quantile(q: number, metric: string, kind: HistogramKind, by: string, sel: string, toMs: number): string {
  const inner =
    kind === HistogramKind.NATIVE
      ? `histogram_quantile(${q}, sum by (${by}) (rate(${metric}{${sel}}[$__rate_interval])))`
      : `histogram_quantile(${q}, sum by (${by}, le) (rate(${metric}_bucket{${sel}}[$__rate_interval])))`;
  return toMs === 1 ? inner : `${inner} * ${toMs}`;
}

/** Span metric queries. `by` uses the logical name `service`; it is mapped to the profile's label. */
/** Counts series per metric name for names matching an anchored regex: which metrics exist, at bounded cost. */
export function countByName(namePattern: string): string {
  return `count by (__name__) ({__name__=~"${escapePromQl(namePattern)}"})`;
}

export function promql(profile: MetricsProfile) {
  const label = (by: string) =>
    by
      .split(',')
      .map((l) => (l.trim() === 'service' ? profile.serviceLabel : l.trim()))
      .join(', ');
  const sel = (service?: string) =>
    service === undefined ? SERVER : `${SERVER},${profile.serviceLabel}="${escapePromQl(service)}"`;
  return {
    serviceLabel: profile.serviceLabel,
    requests: (by: string, service?: string) =>
      `sum by (${label(by)}) (rate(${profile.callsMetric}{${sel(service)}}[$__rate_interval]))`,
    errors: (by: string, service?: string) =>
      `sum by (${label(by)}) (rate(${profile.callsMetric}{${sel(service)},${ERROR}}[$__rate_interval]))`,
    latency: (q: number, by: string, service?: string) =>
      quantile(q, profile.latencyMetric, profile.histogram, label(by), sel(service), profile.latencyToMs),
  };
}

/** Tempo service graph queries: edges from or to one service. */
const GRAPH_REQUESTS = 'traces_service_graph_request_total';
const GRAPH_FAILED = 'traces_service_graph_request_failed_total';
const GRAPH_CLIENT_SECONDS = 'traces_service_graph_request_client_seconds';
const GRAPH_SERVER_SECONDS = 'traces_service_graph_request_server_seconds';

export function serviceGraphQl(side: 'client' | 'server', service: string) {
  const other = side === 'client' ? 'server' : 'client';
  const by = `${other}, connection_type`;
  const sel = `${side}="${escapePromQl(service)}"`;
  // Downstream latency is what the caller sees (client side); callers' latency is the server side.
  const hist = side === 'client' ? GRAPH_CLIENT_SECONDS : GRAPH_SERVER_SECONDS;
  return {
    other,
    requests: `sum by (${by}) (rate(${GRAPH_REQUESTS}{${sel}}[$__rate_interval]))`,
    failed: `sum by (${by}) (rate(${GRAPH_FAILED}{${sel}}[$__rate_interval]))`,
    // Native or classic histogram, whichever exists.
    p95:
      `(histogram_quantile(0.95, sum by (${by}) (rate(${hist}{${sel}}[$__rate_interval])))` +
      ` or histogram_quantile(0.95, sum by (${by}, le) (rate(${hist}_bucket{${sel}}[$__rate_interval])))) * 1000`,
  };
}
