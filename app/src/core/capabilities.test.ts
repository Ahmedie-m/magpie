import { describe, expect, it } from 'vitest';
import { HistogramKind, MetricsSource, Presence } from '../contracts';
import { DETECT_EXPR, detectProfile, profileFromNames } from './capabilities';
import { GrafanaClient, type DsQueryResponse } from './grafanaClient';

describe('profileFromNames', () => {
  it('detects Tempo with native histograms and service graphs', () => {
    const p = profileFromNames([
      'traces_spanmetrics_calls_total',
      'traces_spanmetrics_latency',
      'traces_spanmetrics_latency_bucket',
      'traces_service_graph_request_total',
    ]);
    expect(p).toMatchObject({
      source: MetricsSource.TEMPO,
      histogram: HistogramKind.NATIVE,
      latencyToMs: 1000,
      serviceLabel: 'service',
      serviceGraph: Presence.PRESENT,
    });
  });

  it('detects Tempo with classic buckets only', () => {
    const p = profileFromNames(['traces_spanmetrics_calls_total', 'traces_spanmetrics_latency_bucket']);
    expect(p.histogram).toBe(HistogramKind.CLASSIC);
    expect(p.serviceGraph).toBe(Presence.ABSENT);
  });

  it('prefers Tempo when both sources exist', () => {
    const p = profileFromNames(['traces_span_metrics_calls_total', 'traces_spanmetrics_calls_total']);
    expect(p.source).toBe(MetricsSource.TEMPO);
  });

  it('detects the collector connector and its unit from the name suffix', () => {
    const seconds = profileFromNames([
      'traces_span_metrics_calls_total',
      'traces_span_metrics_duration_seconds_bucket',
    ]);
    expect(seconds).toMatchObject({
      source: MetricsSource.OTEL_COLLECTOR,
      latencyMetric: 'traces_span_metrics_duration_seconds',
      histogram: HistogramKind.CLASSIC,
      latencyToMs: 1000,
      serviceLabel: 'service_name',
    });
    const bare = profileFromNames(['traces_span_metrics_calls_total', 'traces_span_metrics_duration']);
    expect(bare).toMatchObject({ histogram: HistogramKind.NATIVE, latencyToMs: 1 });
    const noLatency = profileFromNames(['traces_span_metrics_calls_total']);
    expect(noLatency.latencyMetric).toBe('traces_span_metrics_duration');
  });

  it('reports no metrics but keeps service graph presence', () => {
    const p = profileFromNames(['traces_service_graph_request_total', 'up']);
    expect(p.source).toBe(MetricsSource.NONE);
    expect(p.serviceGraph).toBe(Presence.PRESENT);
  });

  it('anchors the detection regex to known names', () => {
    expect(DETECT_EXPR.startsWith('count by (__name__) ({__name__=~"traces_spanmetrics_calls_total|')).toBe(true);
    const regex = new RegExp(`^(?:${/=~"(.*)"\}/.exec(DETECT_EXPR)?.[1] ?? ''})$`);
    expect(regex.test('traces_span_metrics_duration_milliseconds_bucket')).toBe(true);
    expect(regex.test('traces_spanmetrics_calls_total_extra')).toBe(false);
  });
});

describe('detectProfile', () => {
  it('reads __name__ labels from the detection query', async () => {
    const body: DsQueryResponse = {
      results: {
        detect: {
          frames: ['traces_spanmetrics_calls_total', 'traces_spanmetrics_latency_bucket'].map((name) => ({
            schema: {
              fields: [
                { name: 'Time', type: 'time' },
                { name: 'Value', type: 'number', labels: { __name__: name } },
              ],
            },
            data: { values: [[0], [3]] },
          })),
        },
      },
    };
    const client = new GrafanaClient('');
    client.query = () => Promise.resolve(body);
    const p = await detectProfile(client, 'm', { fromMs: 0, toMs: 1 });
    expect(p.source).toBe(MetricsSource.TEMPO);
    expect(p.histogram).toBe(HistogramKind.CLASSIC);
  });
});
