import { describe, expect, it } from 'vitest';
import { profileFromNames } from './capabilities';
import { countByName, escapePromQl, promql, serviceGraphQl } from './promql';
import { TEMPO_NATIVE } from './testProfiles';

describe('escapePromQl', () => {
  it('escapes backslashes, quotes and newlines', () => {
    expect(escapePromQl('a"b\\c\nd')).toBe('a\\"b\\\\c\\nd');
  });
});

describe('promql', () => {
  it('scopes to server spans and an escaped service', () => {
    const expr = promql(TEMPO_NATIVE).errors('span_name', 'svc"x');
    expect(expr).toContain('span_kind="SPAN_KIND_SERVER",service="svc\\"x"');
    expect(expr).toContain('status_code="STATUS_CODE_ERROR"');
    expect(expr.startsWith('sum by (span_name)')).toBe(true);
  });

  it('uses the native histogram and converts seconds to milliseconds', () => {
    const expr = promql(TEMPO_NATIVE).latency(0.99, 'service');
    expect(expr).toBe(
      'histogram_quantile(0.99, sum by (service) (rate(traces_spanmetrics_latency{span_kind="SPAN_KIND_SERVER"}[$__rate_interval]))) * 1000',
    );
  });

  it('uses classic buckets, the collector service label, and no conversion for milliseconds', () => {
    const otel = profileFromNames([
      'traces_span_metrics_calls_total',
      'traces_span_metrics_duration_milliseconds_bucket',
    ]);
    const q = promql(otel);
    expect(q.requests('service, service_version', 'a')).toBe(
      'sum by (service_name, service_version) (rate(traces_span_metrics_calls_total{span_kind="SPAN_KIND_SERVER",service_name="a"}[$__rate_interval]))',
    );
    const latency = q.latency(0.5, 'span_name');
    expect(latency).toContain('sum by (span_name, le) (rate(traces_span_metrics_duration_milliseconds_bucket{');
    expect(latency.endsWith('* 1000')).toBe(false);
  });
});

describe('serviceGraphQl', () => {
  it('reads downstream edges on the client side with client latency', () => {
    const q = serviceGraphQl('client', 'checkout');
    expect(q.other).toBe('server');
    expect(q.requests).toBe(
      'sum by (server, connection_type) (rate(traces_service_graph_request_total{client="checkout"}[$__rate_interval]))',
    );
    expect(q.p95).toContain('traces_service_graph_request_client_seconds{client="checkout"}');
    expect(q.p95).toContain('traces_service_graph_request_client_seconds_bucket{client="checkout"}');
  });

  it('reads callers on the server side with server latency', () => {
    const q = serviceGraphQl('server', 'pay"x');
    expect(q.other).toBe('client');
    expect(q.failed).toContain('traces_service_graph_request_failed_total{server="pay\\"x"}');
    expect(q.p95).toContain('traces_service_graph_request_server_seconds');
  });
});

describe('countByName', () => {
  it('counts series per metric name for an anchored name regex', () => {
    expect(countByName('a_total|b(_bucket)?')).toBe('count by (__name__) ({__name__=~"a_total|b(_bucket)?"})');
  });

  it('escapes quotes so a pattern cannot close the matcher', () => {
    expect(countByName('x"}) or vector(1')).toBe('count by (__name__) ({__name__=~"x\\"}) or vector(1"})');
  });
});
