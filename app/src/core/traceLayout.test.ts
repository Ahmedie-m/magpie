import { describe, expect, it } from 'vitest';
import { Completeness, SpanStatus, type Span, type Trace } from '../contracts';
import { OTHER_SLOT, flameLayout, serviceBreakdown, serviceSlots, spanGroups, waterfallLayout } from './traceLayout';

const span = (
  spanId: string,
  parentSpanId: string | undefined,
  service: string,
  startMs: number,
  durationMs: number,
  depth: number,
): Span => ({
  spanId,
  parentSpanId,
  service,
  name: spanId,
  kind: 'server',
  status: SpanStatus.UNSET,
  statusMessage: '',
  startMs,
  durationMs,
  depth,
  attributes: [],
  resource: [],
});

// Root 0..100; two concurrent children 10..60 and 20..50; one grandchild 30..40 under the second.
const trace: Trace = {
  traceId: 't',
  startMs: 0,
  durationMs: 100,
  rootService: 'gw',
  rootName: 'a',
  services: ['db', 'gw', 'pay'],
  completeness: Completeness.COMPLETE,
  spans: [
    span('a', undefined, 'gw', 0, 100, 0),
    span('b', 'a', 'pay', 10, 50, 1),
    span('c', 'a', 'db', 20, 30, 1),
    span('d', 'c', 'db', 30, 10, 2),
  ],
};

describe('trace layout', () => {
  it('waterfall: one row per span with offsets as percentages', () => {
    expect(waterfallLayout(trace).map((p) => [p.span.spanId, p.row, p.leftPct, p.widthPct])).toEqual([
      ['a', 0, 0, 100],
      ['b', 1, 10, 50],
      ['c', 2, 20, 30],
      ['d', 3, 30, 10],
    ]);
  });

  it('flame graph: concurrent siblings get separate rows, children sit below their parent', () => {
    expect(flameLayout(trace).map((p) => [p.span.spanId, p.row])).toEqual([
      ['a', 0],
      ['b', 1],
      ['c', 2],
      ['d', 3],
    ]);
    const sequential = {
      ...trace,
      spans: [span('a', undefined, 'gw', 0, 100, 0), span('b', 'a', 'pay', 0, 40, 1), span('c', 'a', 'db', 50, 40, 1)],
    };
    expect(flameLayout(sequential).map((p) => p.row)).toEqual([0, 1, 1]);
  });

  it('colours services by first appearance, the root first, folding past eight into other', () => {
    expect([...serviceSlots(trace)]).toEqual([
      ['gw', 0],
      ['pay', 1],
      ['db', 2],
    ]);
    const many = { spans: Array.from({ length: 10 }, (_, i) => span(`s${i}`, undefined, `svc${i}`, 0, 1, 0)) };
    expect(serviceSlots(many).get('svc9')).toBe(OTHER_SLOT);
  });

  it('breaks the trace down by exclusive time per service', () => {
    expect(serviceBreakdown(trace)).toEqual([
      { service: 'pay', selfMs: 50 },
      { service: 'db', selfMs: 30 },
      { service: 'gw', selfMs: 20 },
    ]);
  });
});

describe('spanGroups', () => {
  it('groups by service and resource with counts, average and exclusive time', () => {
    const twice = {
      ...trace,
      spans: [...trace.spans, span('e', 'a', 'db', 60, 20, 1)].map((s) =>
        s.service === 'db' ? { ...s, name: 'query' } : s,
      ),
    };
    const db = spanGroups(twice).find((g) => g.service === 'db');
    expect(db).toMatchObject({ resource: 'query', spans: 3, avgMs: 20, execMs: 50, spanIds: ['c', 'd', 'e'] });
  });
});
