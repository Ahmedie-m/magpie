// Service page data: RED over time and per-resource breakdown. No React imports.
import type { MetricsProfile, ResourceSummary, ServiceDetail, TimeWindow } from '../contracts';
import { healthFrom } from './catalog';
import { framesToSeries, framesToTimeSeries, instantQuery, rangeQuery, type GrafanaClient } from './grafanaClient';
import { promql } from './promql';
import { stepMs } from './time';

function firstPoints(frames: Parameters<typeof framesToTimeSeries>[0]): [number, number][] {
  return framesToTimeSeries(frames)[0]?.points ?? [];
}

export async function loadService(
  client: GrafanaClient,
  metricsUid: string,
  window: TimeWindow,
  service: string,
  environment: string,
  profile: MetricsProfile,
): Promise<ServiceDetail> {
  const step = stepMs(window);
  const q = promql(profile);
  const res = await client.query(window, [
    rangeQuery('requests', metricsUid, q.requests('service', service), step),
    rangeQuery('errors', metricsUid, q.errors('service', service), step),
    rangeQuery('p50', metricsUid, q.latency(0.5, 'service', service), step),
    rangeQuery('p95', metricsUid, q.latency(0.95, 'service', service), step),
    rangeQuery('p99', metricsUid, q.latency(0.99, 'service', service), step),
    instantQuery('res_rate', metricsUid, q.requests('span_name', service)),
    instantQuery('res_errors', metricsUid, q.errors('span_name', service)),
    instantQuery('res_p95', metricsUid, q.latency(0.95, 'span_name', service)),
  ]);

  const requests = firstPoints(res.results['requests']?.frames);
  const errors = firstPoints(res.results['errors']?.frames);
  const p50 = firstPoints(res.results['p50']?.frames);
  const p95 = firstPoints(res.results['p95']?.frames);
  const p99 = firstPoints(res.results['p99']?.frames);

  const avg = (points: [number, number][]) =>
    points.length === 0 ? Number.NaN : points.reduce((sum, p) => sum + p[1], 0) / points.length;
  const rps = avg(requests);
  const errorRatePercent = rps > 0 ? (avg(errors) / rps) * 100 : 0;

  const pick = (refId: string) =>
    new Map(framesToSeries(res.results[refId]?.frames).map((r) => [r.labels['span_name'] ?? '', r.value]));
  const resRate = pick('res_rate');
  const resErrors = pick('res_errors');
  const resP95 = pick('res_p95');
  const resources: ResourceSummary[] = [...resRate.entries()]
    .filter(([name]) => name !== '')
    .map(([name, rate]) => ({
      name,
      requestsPerSecond: rate,
      errorRatePercent: rate > 0 ? ((resErrors.get(name) ?? 0) / rate) * 100 : 0,
      p95LatencyMs: resP95.get(name) ?? Number.NaN,
    }))
    .sort((a, b) => b.requestsPerSecond - a.requestsPerSecond);

  return {
    identity: { service, environment },
    health: healthFrom(errorRatePercent, rps),
    requestsPerSecond: rps,
    errorRatePercent,
    p95LatencyMs: avg(p95),
    timeline: requests.map(([t, r], i) => ({
      timeMs: t,
      requests: r,
      errors: errors[i]?.[1] ?? 0,
      p50Ms: p50[i]?.[1] ?? Number.NaN,
      p95Ms: p95[i]?.[1] ?? Number.NaN,
      p99Ms: p99[i]?.[1] ?? Number.NaN,
    })),
    resources,
  };
}
