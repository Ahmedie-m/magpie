import { describe, expect, it } from 'vitest';
import { fixtureKey, rebaseTimes } from './fixtureKey';

describe('fixtureKey', () => {
  it('is stable, order independent, and ignores time window fields', () => {
    const a = [
      { refId: 'b', expr: 'up', instant: true, range: false, intervalMs: 15_000 },
      { refId: 'a', expr: 'down', instant: false, range: true },
    ];
    const b = [
      { refId: 'a', expr: 'down', instant: false, range: true, intervalMs: 60_000 },
      { refId: 'b', expr: 'up', instant: true, range: false },
    ];
    expect(fixtureKey(a)).toBe(fixtureKey(b));
    expect(fixtureKey(a)).toMatch(/^[0-9a-f]{8}$/);
    expect(fixtureKey([{ refId: 'b', expr: 'other' }])).not.toBe(fixtureKey(a));
  });

  it('keeps Prometheus keys stable and tells Tempo queries apart', () => {
    // A key recorded before Tempo fields existed: changing it would orphan published fixtures.
    expect(fixtureKey([{ refId: 'A', expr: 'up', instant: true, range: false }])).toBe(
      fixtureKey([{ refId: 'A', expr: 'up', instant: true, range: false, intervalMs: 1 } as never]),
    );
    const byId = (query: string) => fixtureKey([{ refId: 'trace', queryType: 'traceId', query }]);
    expect(byId('a')).not.toBe(byId('b'));
    expect(fixtureKey([{ refId: 't', queryType: 'traceql', query: '{}', limit: 5 }])).not.toBe(
      fixtureKey([{ refId: 't', queryType: 'traceql', query: '{}', limit: 6 }]),
    );
  });
});

describe('rebaseTimes', () => {
  it('shifts only time fields', () => {
    const body = {
      results: {
        A: {
          frames: [
            {
              schema: { fields: [{ type: 'time' }, { type: 'number' }] },
              data: {
                values: [
                  [1000, 2000],
                  [5, 6],
                ],
              },
            },
          ],
        },
        B: {},
      },
    };
    const shifted = rebaseTimes(body, 500);
    expect(shifted.results.A.frames[0]?.data.values).toEqual([
      [1500, 2500],
      [5, 6],
    ]);
  });

  it("shifts the span start times of Tempo's Trace frame, a number field", () => {
    const frame = (meta: Record<string, string>) => ({
      schema: {
        meta,
        fields: [
          { name: 'startTime', type: 'number' },
          { name: 'duration', type: 'number' },
        ],
      },
      data: { values: [[1000], [7]] },
    });
    const body = {
      results: { trace: { frames: [frame({ preferredVisualisationType: 'trace' })] }, other: { frames: [frame({})] } },
    };
    const shifted = rebaseTimes(body, 500);
    expect(shifted.results.trace.frames[0]?.data.values).toEqual([[1500], [7]]);
    expect(shifted.results.other.frames[0]?.data.values).toEqual([[1000], [7]]);
  });
});
