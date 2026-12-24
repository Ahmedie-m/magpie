import { describe, expect, it } from 'vitest';
import { STILL, TIMESERIES_DEFAULTS } from './charts';

// These props are fixed for every chart, since ESLint lets only ui/charts.tsx import the library.
describe('chart defaults', () => {
  it('draws straight lines between points, so no values are invented between samples', () => {
    expect(TIMESERIES_DEFAULTS.curveType).toBe('linear');
  });

  it('does not animate', () => {
    expect(STILL).toEqual({ isAnimationActive: false });
  });
});
