import { describe, expect, it } from 'vitest';
import { describeRange, parseRelative, stepMs, windowEndingNow, windowFor } from './time';

describe('parseRelative', () => {
  it.each([
    ['15m', 900_000],
    ['1h', 3_600_000],
    [' 2D ', 172_800_000],
    ['1w', 604_800_000],
  ])('%s', (text, ms) => {
    expect(parseRelative(text)).toBe(ms);
  });

  it.each(['', '0h', 'h', '1y', 'now-1h'])('rejects %j', (text) => {
    expect(parseRelative(text)).toBeUndefined();
  });
});

describe('windowFor', () => {
  it('ends now and falls back to 1h', () => {
    expect(windowFor('15m', 1_000_000)).toEqual({ fromMs: 100_000, toMs: 1_000_000 });
    expect(windowFor('junk', 10_000_000)).toEqual({ fromMs: 6_400_000, toMs: 10_000_000 });
  });
});

describe('windowEndingNow', () => {
  it('spans the range up to now', () => {
    const w = windowEndingNow('15m');
    expect(w.toMs - w.fromMs).toBe(900_000);
  });
});

describe('describeRange', () => {
  it('pluralizes', () => {
    expect(describeRange('1h')).toBe('Past 1 hour');
    expect(describeRange('15m')).toBe('Past 15 minutes');
    expect(describeRange('custom')).toBe('custom');
  });
});

describe('stepMs', () => {
  it('targets about 60 points, at least 15s', () => {
    expect(stepMs({ fromMs: 0, toMs: 3_600_000 })).toBe(60_000);
    expect(stepMs({ fromMs: 0, toMs: 60_000 })).toBe(15_000);
  });
});
