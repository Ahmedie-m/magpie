import { TEMPO_NATIVE } from './testProfiles';
import { describe, expect, it, vi } from 'vitest';
import { HealthState } from '../contracts';
import { healthFrom, loadCatalog, topVersionByService } from './catalog';
import { GrafanaClient, type DataFrame } from './grafanaClient';

const frame = (service: string, values: number[]): DataFrame => ({
  schema: {
    fields: [
      { name: 'Time', type: 'time' },
      { name: 'Value', type: 'number', labels: { service } },
    ],
  },
  data: { values: [values.map((_, i) => i), values] },
});

describe('healthFrom', () => {
  it.each([
    [0, 0, HealthState.NO_DATA],
    [0, Number.NaN, HealthState.NO_DATA],
    [0.5, 10, HealthState.OK],
    [1, 10, HealthState.WARNING],
    [5, 10, HealthState.CRITICAL],
  ])('error %d%% at %d rps is %s', (errors, rps, state) => {
    expect(healthFrom(errors, rps)).toBe(state);
  });
});

describe('loadCatalog', () => {
  it('joins rate, errors, p95 and trend by service', async () => {
    const client = new GrafanaClient('');
    vi.spyOn(client, 'query').mockResolvedValue({
      results: {
        rate: { frames: [frame('checkout', [10]), frame('auth', [4])] },
        errors: { frames: [frame('checkout', [1])] },
        p95: { frames: [frame('checkout', [120]), frame('auth', [30])] },
        rate_series: { frames: [frame('checkout', [8, 9, 10])] },
      },
    });

    const rows = await loadCatalog(client, 'mimir', { fromMs: 0, toMs: 3_600_000 }, 'production', TEMPO_NATIVE);

    expect(rows.map((r) => r.identity.service)).toEqual(['auth', 'checkout']);
    expect(rows[1]).toMatchObject({ requestsPerSecond: 10, errorRatePercent: 10, p95LatencyMs: 120 });
    expect(rows[1]?.requestsTrend).toEqual([8, 9, 10]);
    expect(rows[1]?.health).toBe(HealthState.CRITICAL);
    expect(rows[0]?.health).toBe(HealthState.OK);
    expect(rows[0]?.requestsTrend).toEqual([]);
  });
});

describe('loadCatalog edge cases', () => {
  it('ignores series without a service label and handles zero traffic', async () => {
    const client = new GrafanaClient('');
    const unlabelled: DataFrame = {
      schema: { fields: [{ name: 'Value', type: 'number' }] },
      data: { values: [[1]] },
    };
    vi.spyOn(client, 'query').mockResolvedValue({
      results: { rate: { frames: [frame('idle', [0]), unlabelled] } },
    });
    const rows = await loadCatalog(client, 'm', { fromMs: 0, toMs: 60_000 }, 'prod', TEMPO_NATIVE);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ errorRatePercent: 0, health: HealthState.NO_DATA });
    expect(rows[0]?.p95LatencyMs).toBeNaN();
  });
});

describe('topVersionByService', () => {
  it('picks the version with most traffic and skips unlabelled rows', () => {
    const map = topVersionByService([
      { labels: { service: 'a', service_version: 'v1' }, value: 1 },
      { labels: { service: 'a', service_version: 'v2' }, value: 9 },
      { labels: { service: 'a' }, value: 100 },
      { labels: { service: 'b', service_version: 'v7' }, value: 3 },
    ]);
    expect(Object.fromEntries(map)).toEqual({ a: 'v2', b: 'v7' });
  });
});
