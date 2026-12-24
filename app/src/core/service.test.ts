import { TEMPO_NATIVE } from './testProfiles';
import { describe, expect, it, vi } from 'vitest';
import { HealthState } from '../contracts';
import { GrafanaClient, type DataFrame } from './grafanaClient';
import { loadService } from './service';

const series = (labels: Record<string, string>, values: number[]): DataFrame => ({
  schema: {
    fields: [
      { name: 'Time', type: 'time' },
      { name: 'Value', type: 'number', labels },
    ],
  },
  data: { values: [values.map((_, i) => i * 1000), values] },
});

describe('loadService', () => {
  it('averages RED, builds the timeline and sorts resources by traffic', async () => {
    const client = new GrafanaClient('');
    const spy = vi.spyOn(client, 'query').mockResolvedValue({
      results: {
        requests: { frames: [series({ service: 'checkout' }, [10, 30])] },
        errors: { frames: [series({ service: 'checkout' }, [1, 1])] },
        p50: { frames: [series({}, [50, 50])] },
        p95: { frames: [series({}, [100, 200])] },
        p99: { frames: [series({}, [300, 300])] },
        res_rate: { frames: [series({ span_name: 'GET /a' }, [5]), series({ span_name: 'POST /b' }, [15])] },
        res_errors: { frames: [series({ span_name: 'POST /b' }, [3])] },
        res_p95: { frames: [series({ span_name: 'GET /a' }, [40])] },
      },
    });

    const detail = await loadService(client, 'mimir', { fromMs: 0, toMs: 3_600_000 }, 'checkout', 'prod', TEMPO_NATIVE);

    expect(detail.requestsPerSecond).toBe(20);
    expect(detail.errorRatePercent).toBe(5);
    expect(detail.health).toBe(HealthState.CRITICAL);
    expect(detail.p95LatencyMs).toBe(150);
    expect(detail.timeline[1]).toEqual({ timeMs: 1000, requests: 30, errors: 1, p50Ms: 50, p95Ms: 200, p99Ms: 300 });
    expect(detail.resources.map((r) => r.name)).toEqual(['POST /b', 'GET /a']);
    expect(detail.resources[0]?.errorRatePercent).toBe(20);
    expect(detail.resources[0]?.p95LatencyMs).toBeNaN();

    const queries = spy.mock.calls[0]?.[1] ?? [];
    expect(JSON.stringify(queries)).toContain('service=\\"checkout\\"');
  });

  it('reports no data for an idle service', async () => {
    const client = new GrafanaClient('');
    vi.spyOn(client, 'query').mockResolvedValue({ results: {} });
    const detail = await loadService(client, 'mimir', { fromMs: 0, toMs: 1 }, 'idle', 'prod', TEMPO_NATIVE);
    expect(detail.health).toBe(HealthState.NO_DATA);
    expect(detail.timeline).toEqual([]);
    expect(detail.resources).toEqual([]);
  });
});

describe('loadService edge cases', () => {
  it('drops unnamed resources and tolerates shorter error and latency series', async () => {
    const client = new GrafanaClient('');
    vi.spyOn(client, 'query').mockResolvedValue({
      results: {
        requests: { frames: [series({}, [10, 10])] },
        errors: { frames: [series({}, [0])] },
        res_rate: { frames: [series({}, [5]), series({ span_name: 'GET /x' }, [0])] },
      },
    });
    const detail = await loadService(client, 'm', { fromMs: 0, toMs: 1 }, 's', 'prod', TEMPO_NATIVE);
    expect(detail.timeline[1]).toMatchObject({ errors: 0 });
    expect(detail.timeline[1]?.p95Ms).toBeNaN();
    expect(detail.resources).toEqual([
      { name: 'GET /x', requestsPerSecond: 0, errorRatePercent: 0, p95LatencyMs: Number.NaN },
    ]);
  });
});
