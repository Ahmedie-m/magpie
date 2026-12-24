import { describe, expect, it } from 'vitest';
import { applyPatch, oneOf } from './useUrlState';

const Color = { RED: 'red', BLUE: 'blue' } as const;

describe('applyPatch', () => {
  it('sets, joins lists and keeps other keys', () => {
    const next = applyPatch(new URLSearchParams('range=1h&q=api'), { team: ['a', 'b'], view: 'reliability' });
    expect(next.toString()).toBe('range=1h&q=api&team=a%2Cb&view=reliability');
  });

  it('removes a key for an empty value or list', () => {
    const next = applyPatch(new URLSearchParams('q=api&team=a&range=1h'), { q: '', team: [] });
    expect(next.toString()).toBe('range=1h');
  });

  it('does not change the params it was given', () => {
    const current = new URLSearchParams('q=api');
    applyPatch(current, { q: 'web' });
    expect(current.get('q')).toBe('api');
  });
});

describe('oneOf', () => {
  it('accepts a value of the enum', () => {
    expect(oneOf('blue', Color, Color.RED)).toBe('blue');
  });

  it('falls back for unknown or missing values, since URLs are user input', () => {
    expect(oneOf('green', Color, Color.RED)).toBe('red');
    expect(oneOf(null, Color, Color.BLUE)).toBe('blue');
  });
});
