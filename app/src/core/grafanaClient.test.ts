import { afterEach, describe, expect, it, vi } from 'vitest';
import { framesToSeries, framesToTimeSeries, GrafanaClient, instantQuery, rangeQuery } from './grafanaClient';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GrafanaClient.query', () => {
  it('posts to /api/ds/query with same-origin credentials', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ results: {} }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);

    await new GrafanaClient('/grafana').query({ fromMs: 1, toMs: 2 }, [{ refId: 'A', datasource: { uid: 'x' } }]);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/grafana/api/ds/query');
    expect(init.credentials).toBe('same-origin');
    expect(JSON.parse(init.body as string)).toMatchObject({ from: '1', to: '2' });
  });

  it('throws on HTTP errors', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 403 })));
    await expect(new GrafanaClient('').query({ fromMs: 1, toMs: 2 }, [])).rejects.toThrow(/403/);
  });

  it("returns Grafana's per-query errors from a 400", async () => {
    const body = { results: { trace: { error: 'trace with id ff not found', status: 500, frames: [] } } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 400 })));
    await expect(new GrafanaClient('').query({ fromMs: 1, toMs: 2 }, [])).resolves.toEqual(body);
  });
});

describe('framesToSeries', () => {
  it('returns [] for missing frames and frames without numbers', () => {
    expect(framesToSeries(undefined)).toEqual([]);
    expect(framesToSeries([{ schema: { fields: [{ name: 't', type: 'time' }] }, data: { values: [[1]] } }])).toEqual(
      [],
    );
  });

  it('takes the last value and its labels', () => {
    const rows = framesToSeries([
      {
        schema: {
          fields: [
            { name: 't', type: 'time' },
            { name: 'v', type: 'number', labels: { service: 'a' } },
          ],
        },
        data: {
          values: [
            [1, 2],
            [5, 7],
          ],
        },
      },
    ]);
    expect(rows).toEqual([{ labels: { service: 'a' }, value: 7 }]);
  });
});

describe('framesToTimeSeries', () => {
  it('uses the index as time when a frame has no time field, and {} when a field has no labels', () => {
    const series = framesToTimeSeries([
      { schema: { fields: [{ name: 'v', type: 'number' }] }, data: { values: [[3, 4]] } },
    ]);
    expect(series).toEqual([
      {
        labels: {},
        points: [
          [0, 3],
          [1, 4],
        ],
      },
    ]);
  });

  it("builds query objects in Grafana's Prometheus model", () => {
    expect(instantQuery('A', 'u', 'up')).toMatchObject({ instant: true, range: false, expr: 'up' });
    expect(rangeQuery('B', 'u', 'up', 60_000)).toMatchObject({ instant: false, range: true, intervalMs: 60_000 });
  });
});
