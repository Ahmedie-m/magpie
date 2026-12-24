// Dependencies and callers of one service from Tempo service graph metrics. No React imports.
import { DependencyKind, EdgeDirection, type DependencySummary, type TimeWindow } from '../contracts';
import { framesToSeries, instantQuery, type GrafanaClient } from './grafanaClient';
import { serviceGraphQl } from './promql';

/** Kind from Tempo's connection_type only, never from host names. */
export function kindOf(connectionType: string | undefined): DependencyKind {
  switch (connectionType) {
    case 'database':
      return DependencyKind.DATABASE;
    case 'messaging_system':
      return DependencyKind.MESSAGING;
    case 'virtual_node':
      return DependencyKind.EXTERNAL;
    default:
      return DependencyKind.SERVICE;
  }
}

type Rows = ReturnType<typeof framesToSeries>;

/** Pure: join rate, failed and p95 rows for one side into summaries, busiest first. */
export function edgesFrom(
  direction: EdgeDirection,
  other: string,
  requests: Rows,
  failed: Rows,
  p95: Rows,
): DependencySummary[] {
  const key = (r: Rows[number]) => `${r.labels[other] ?? ''}\u0000${r.labels['connection_type'] ?? ''}`;
  const failedBy = new Map(failed.map((r) => [key(r), r.value]));
  const p95By = new Map(p95.map((r) => [key(r), r.value]));
  return requests
    .filter((r) => (r.labels[other] ?? '') !== '' && r.value > 0)
    .map((r) => ({
      name: r.labels[other] ?? '',
      kind: kindOf(r.labels['connection_type']),
      direction,
      requestsPerSecond: r.value,
      errorRatePercent: ((failedBy.get(key(r)) ?? 0) / r.value) * 100,
      p95LatencyMs: p95By.get(key(r)) ?? Number.NaN,
    }))
    .sort((a, b) => b.requestsPerSecond - a.requestsPerSecond);
}

export async function loadDependencies(
  client: GrafanaClient,
  metricsUid: string,
  window: TimeWindow,
  service: string,
): Promise<DependencySummary[]> {
  const down = serviceGraphQl('client', service);
  const up = serviceGraphQl('server', service);
  const res = await client.query(window, [
    instantQuery('down_rate', metricsUid, down.requests),
    instantQuery('down_failed', metricsUid, down.failed),
    instantQuery('down_p95', metricsUid, down.p95),
    instantQuery('up_rate', metricsUid, up.requests),
    instantQuery('up_failed', metricsUid, up.failed),
    instantQuery('up_p95', metricsUid, up.p95),
  ]);
  const rows = (refId: string) => framesToSeries(res.results[refId]?.frames);
  return [
    ...edgesFrom(EdgeDirection.DOWNSTREAM, down.other, rows('down_rate'), rows('down_failed'), rows('down_p95')),
    ...edgesFrom(EdgeDirection.UPSTREAM, up.other, rows('up_rate'), rows('up_failed'), rows('up_p95')),
  ];
}
