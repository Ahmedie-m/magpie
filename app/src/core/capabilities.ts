// Detects which span metrics exist. No React imports.
// The only module, with promql.ts, allowed to name span metrics (checked by scripts/check.mjs).
import { HistogramKind, MetricsSource, Presence, type MetricsProfile, type TimeWindow } from '../contracts';
import { framesToSeries, instantQuery, type GrafanaClient } from './grafanaClient';
import { countByName } from './promql';

const TEMPO_CALLS = 'traces_spanmetrics_calls_total';
const TEMPO_LATENCY = 'traces_spanmetrics_latency';
const OTEL_CALLS = 'traces_span_metrics_calls_total';
// Collector histogram: traces.span.metrics.duration, maybe with a unit suffix after Prometheus translation.
const OTEL_LATENCY = /^(traces_span_metrics_duration(?:_(seconds|milliseconds))?)(_bucket)?$/;
const SERVICE_GRAPH = 'traces_service_graph_request_total';

/** One instant query that returns the known metric names present (anchored regex, bounded cost). */
export const DETECT_EXPR = countByName(
  [
    TEMPO_CALLS,
    `${TEMPO_LATENCY}(_bucket)?`,
    OTEL_CALLS,
    'traces_span_metrics_duration(_seconds|_milliseconds)?(_bucket)?',
    SERVICE_GRAPH,
  ].join('|'),
);

export const NO_METRICS: MetricsProfile = {
  source: MetricsSource.NONE,
  callsMetric: TEMPO_CALLS,
  latencyMetric: TEMPO_LATENCY,
  histogram: HistogramKind.CLASSIC,
  latencyToMs: 1000,
  serviceLabel: 'service',
  serviceGraph: Presence.ABSENT,
};

/** Pure: build the profile from the metric names that exist. Tempo wins when both exist. */
export function profileFromNames(names: readonly string[]): MetricsProfile {
  const has = new Set(names);
  const serviceGraph = has.has(SERVICE_GRAPH) ? Presence.PRESENT : Presence.ABSENT;
  if (has.has(TEMPO_CALLS)) {
    return {
      source: MetricsSource.TEMPO,
      callsMetric: TEMPO_CALLS,
      latencyMetric: TEMPO_LATENCY,
      histogram: has.has(TEMPO_LATENCY) ? HistogramKind.NATIVE : HistogramKind.CLASSIC,
      latencyToMs: 1000, // Tempo records span latency in seconds
      serviceLabel: 'service',
      serviceGraph,
    };
  }
  if (has.has(OTEL_CALLS)) {
    const latency = names.map((n) => OTEL_LATENCY.exec(n)).find((m) => m !== null);
    const base = latency?.[1] ?? 'traces_span_metrics_duration';
    const unit = latency?.[2];
    return {
      source: MetricsSource.OTEL_COLLECTOR,
      callsMetric: OTEL_CALLS,
      latencyMetric: base,
      histogram: has.has(base) ? HistogramKind.NATIVE : HistogramKind.CLASSIC,
      latencyToMs: unit === 'seconds' ? 1000 : 1, // the connector's default unit is ms
      serviceLabel: 'service_name',
      serviceGraph,
    };
  }
  return { ...NO_METRICS, serviceGraph };
}

export async function detectProfile(
  client: GrafanaClient,
  metricsUid: string,
  window: TimeWindow,
): Promise<MetricsProfile> {
  const res = await client.query(window, [instantQuery('detect', metricsUid, DETECT_EXPR)]);
  const names = framesToSeries(res.results['detect']?.frames).flatMap((r) => {
    const name = r.labels['__name__'];
    return name === undefined ? [] : [name];
  });
  return profileFromNames(names);
}
