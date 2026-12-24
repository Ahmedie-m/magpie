// Catalog data from Tempo span metrics. No React imports.
import { HealthState, type MetricsProfile, type ServiceSummary, type TimeWindow } from '../contracts';
import { framesToSeries, framesToTimeSeries, instantQuery, rangeQuery, type GrafanaClient } from './grafanaClient';
import { promql } from './promql';
import { stepMs } from './time';

/** Thresholds for the health roll-up. */
export function healthFrom(errorRatePercent: number, requestsPerSecond: number): HealthState {
  if (!Number.isFinite(requestsPerSecond) || requestsPerSecond === 0) return HealthState.NO_DATA;
  if (errorRatePercent >= 5) return HealthState.CRITICAL;
  if (errorRatePercent >= 1) return HealthState.WARNING;
  return HealthState.OK;
}

function byLabel<T>(rows: { labels: Record<string, string>; value: T }[], label: string): Map<string, T> {
  return new Map(
    rows.flatMap((r) => {
      const key = r.labels[label];
      return key === undefined ? [] : [[key, r.value] as const];
    }),
  );
}

/** For each service, the service_version label with the most traffic. */
export function topVersionByService(
  rows: { labels: Record<string, string>; value: number }[],
  serviceLabel = 'service',
): Map<string, string> {
  const best = new Map<string, { version: string; value: number }>();
  for (const r of rows) {
    const service = r.labels[serviceLabel];
    const version = r.labels['service_version'];
    if (service === undefined || version === undefined) continue;
    const current = best.get(service);
    if (!current || r.value > current.value) best.set(service, { version, value: r.value });
  }
  return new Map([...best].map(([s, v]) => [s, v.version]));
}

const versionField = (version: string | undefined) => (version === undefined ? {} : { version });

export async function loadCatalog(
  client: GrafanaClient,
  metricsUid: string,
  window: TimeWindow,
  environment: string,
  profile: MetricsProfile,
): Promise<ServiceSummary[]> {
  const step = stepMs(window);
  const q = promql(profile);
  const label = q.serviceLabel;
  const res = await client.query(window, [
    instantQuery('rate', metricsUid, q.requests('service')),
    instantQuery('errors', metricsUid, q.errors('service')),
    instantQuery('p95', metricsUid, q.latency(0.95, 'service')),
    rangeQuery('rate_series', metricsUid, q.requests('service'), step),
    instantQuery('versions', metricsUid, q.requests('service, service_version')),
  ]);

  const rate = byLabel(framesToSeries(res.results['rate']?.frames), label);
  const errors = byLabel(framesToSeries(res.results['errors']?.frames), label);
  const p95 = byLabel(framesToSeries(res.results['p95']?.frames), label);
  const trend = byLabel(
    framesToTimeSeries(res.results['rate_series']?.frames).map((s) => ({
      labels: s.labels,
      value: s.points.map((p) => p[1]),
    })),
    label,
  );

  const version = topVersionByService(framesToSeries(res.results['versions']?.frames), label);

  return [...rate.keys()].sort().map((service) => {
    const rps = rate.get(service) ?? 0;
    const errorRatePercent = rps > 0 ? ((errors.get(service) ?? 0) / rps) * 100 : 0;
    return {
      identity: { service, environment },
      requestsPerSecond: rps,
      errorRatePercent,
      p95LatencyMs: p95.get(service) ?? Number.NaN,
      health: healthFrom(errorRatePercent, rps),
      requestsTrend: trend.get(service) ?? [],
      ...versionField(version.get(service)),
    };
  });
}
