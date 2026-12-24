import { describe, expect, it } from 'vitest';
import { Completeness, SpanStatus } from '../contracts';
import type { DataFrame, DsQuery, DsQueryResponse } from './grafanaClient';
import { GrafanaClient } from './grafanaClient';
import { frameToTrace, frameToTraceSummaries, loadRecentTraces, loadTrace, traceLookupWindow } from './trace';

// Shapes as Grafana 13.4 with the Tempo plugin 13.5.1 returns them.
const traceFrame: DataFrame = {
  schema: {
    meta: { preferredVisualisationType: 'trace', custom: { partial: false } },
    fields: [
      'traceID',
      'spanID',
      'parentSpanID',
      'operationName',
      'serviceName',
      'kind',
      'statusCode',
      'statusMessage',
      'startTime',
      'duration',
      'tags',
      'serviceTags',
    ].map((name) => ({ name })),
  },
  data: {
    values: [
      ['024576feb1c977eb7074742de60424b5', '024576feb1c977eb7074742de60424b5', '024576feb1c977eb7074742de60424b5'],
      ['c', 'a', 'b'],
      ['a', '', 'a'],
      ['charge', 'POST /checkout', 'reserve'],
      ['payments', 'api-gateway', 'inventory'],
      ['client', 'server', 'client'],
      [2, 0, 1],
      ['card declined', '', ''],
      [1000.5, 1000, 1000.2],
      [30, 50, 10],
      [[{ key: 'http.response.status_code', value: 402 }], [{ key: 'http.request.method', value: 'POST' }], []],
      [[{ key: 'service.name', value: 'payments' }], [], []],
    ],
  },
};

describe('frameToTrace', () => {
  it('orders spans as a tree, parents first and siblings by start time', () => {
    const trace = frameToTrace(traceFrame);
    expect(trace?.spans.map((s) => [s.spanId, s.depth])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 1],
    ]);
  });

  it('maps status, attributes, the root and the whole duration', () => {
    const trace = frameToTrace(traceFrame);
    expect(trace).toMatchObject({
      traceId: '024576feb1c977eb7074742de60424b5',
      rootService: 'api-gateway',
      rootName: 'POST /checkout',
      startMs: 1000,
      durationMs: 50,
      services: ['api-gateway', 'inventory', 'payments'],
      completeness: Completeness.COMPLETE,
    });
    const charge = trace?.spans.find((s) => s.spanId === 'c');
    expect(charge).toMatchObject({ status: SpanStatus.ERROR, statusMessage: 'card declined' });
    expect(charge?.attributes).toEqual([{ key: 'http.response.status_code', value: '402' }]);
    expect(charge?.resource).toEqual([{ key: 'service.name', value: 'payments' }]);
  });

  it('treats a span whose parent is missing as a root, and marks partial traces', () => {
    const partial: DataFrame = {
      schema: { ...traceFrame.schema, meta: { custom: { partial: true } } },
      data: { values: traceFrame.data.values.map((v) => v.slice(0, 1)) },
    };
    const trace = frameToTrace(partial);
    expect(trace?.spans[0]).toMatchObject({ spanId: 'c', depth: 0, parentSpanId: undefined });
    expect(trace?.completeness).toBe(Completeness.PARTIAL);
  });

  it('is undefined without spans', () => {
    expect(frameToTrace(undefined)).toBeUndefined();
    expect(frameToTrace({ schema: { fields: [] }, data: { values: [] } })).toBeUndefined();
  });
});

describe('frameToTraceSummaries', () => {
  it('maps the Traces search frame newest first, padding IDs Tempo shortened', () => {
    const frame: DataFrame = {
      schema: {
        fields: ['traceID', 'startTime', 'traceService', 'traceName', 'traceDuration'].map((name) => ({ name })),
      },
      data: {
        values: [
          ['24576feb1c977eb7074742de60424b5', 'ab'],
          [1000, 2000],
          ['api-gateway', 'web'],
          ['POST /checkout', 'GET /'],
          [50, 7],
        ],
      },
    };
    expect(frameToTraceSummaries(frame)).toEqual([
      {
        traceId: '000000000000000000000000000000ab',
        startMs: 2000,
        durationMs: 7,
        rootService: 'web',
        rootName: 'GET /',
      },
      {
        traceId: '024576feb1c977eb7074742de60424b5',
        startMs: 1000,
        durationMs: 50,
        rootService: 'api-gateway',
        rootName: 'POST /checkout',
      },
    ]);
    expect(frameToTraceSummaries(undefined)).toEqual([]);
  });
});

class FakeClient extends GrafanaClient {
  readonly sent: DsQuery[] = [];
  readonly response: DsQueryResponse;
  constructor(response: DsQueryResponse) {
    super('', {});
    this.response = response;
  }
  override query(_window: unknown, queries: DsQuery[]): Promise<DsQueryResponse> {
    this.sent.push(...queries);
    return Promise.resolve(this.response);
  }
}

describe('loaders', () => {
  const window = { fromMs: 0, toMs: 1 };

  it('loadTrace sends a traceId query with the normalised ID', async () => {
    const client = new FakeClient({ results: { trace: { frames: [traceFrame] } } });
    const trace = await loadTrace(client, 'tempo', window, '24576FEB1C977EB7074742DE60424B5');
    expect(client.sent).toEqual([
      { refId: 'trace', datasource: { uid: 'tempo' }, queryType: 'traceId', query: '024576feb1c977eb7074742de60424b5' },
    ]);
    expect(trace?.spans).toHaveLength(3);
  });

  it("loadTrace reads Tempo's not-found error as no trace, and throws other errors", async () => {
    // As Grafana 13.4 answers for an unknown ID.
    const notFound = 'trace with id ff not found in the selected time range [a to b]; it may exist outside this range';
    const missing = new FakeClient({ results: { trace: { error: notFound, status: 500, frames: [] } } });
    expect(await loadTrace(missing, 'tempo', window, 'ff')).toBeUndefined();
    const broken = new FakeClient({ results: { trace: { error: 'Tempo unavailable', status: 500 } } });
    await expect(loadTrace(broken, 'tempo', window, 'ff')).rejects.toThrow('Tempo unavailable');
  });

  it('traceLookupWindow covers an hour around a known start, else the fallback', () => {
    const fallback = { fromMs: 0, toMs: 10 };
    expect(traceLookupWindow(10_000_000, fallback)).toEqual({ fromMs: 6_400_000, toMs: 13_600_000 });
    expect(traceLookupWindow(undefined, fallback)).toBe(fallback);
    expect(traceLookupWindow(Number.NaN, fallback)).toBe(fallback);
  });

  it('loadTrace sends nothing for an invalid ID', async () => {
    const client = new FakeClient({ results: {} });
    expect(await loadTrace(client, 'tempo', window, 'nope')).toBeUndefined();
    expect(client.sent).toEqual([]);
  });

  it('loadRecentTraces searches with TraceQL for the service', async () => {
    const client = new FakeClient({ results: {} });
    expect(await loadRecentTraces(client, 'tempo', window, 'checkout', 5)).toEqual([]);
    expect(client.sent[0]).toMatchObject({
      queryType: 'traceql',
      query: '{ resource.service.name = "checkout" }',
      limit: 5,
      tableType: 'traces',
    });
  });
});
