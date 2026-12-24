import { describe, expect, it } from 'vitest';
import { escapeTraceQl, normalizeTraceId, searchedTraceId, serviceTracesQuery } from './traceql';

describe('normalizeTraceId', () => {
  it('pads IDs whose leading zeros Tempo search dropped, and lower-cases', () => {
    expect(normalizeTraceId('24576FEB1C977EB7074742DE60424B5')).toBe('024576feb1c977eb7074742de60424b5');
  });

  it('rejects what is not a hex trace ID', () => {
    expect(normalizeTraceId('0'.repeat(33))).toBeUndefined();
    expect(normalizeTraceId('not-a-trace')).toBeUndefined();
    expect(normalizeTraceId('')).toBeUndefined();
  });
});

describe('searchedTraceId', () => {
  it.each([
    ['  4BF92F3577B34DA6A3CE929D0E0E4736 ', '4bf92f3577b34da6a3ce929d0e0e4736'],
    ['00f067aa0ba902b7', undefined],
    ['4bf92f3577b34da6a3ce929d0e0e473', undefined],
    ['order 42', undefined],
  ])('%s gives %s', (input, id) => {
    expect(searchedTraceId(input)).toBe(id);
  });
});

describe('serviceTracesQuery', () => {
  it('matches on the resource service name', () => {
    expect(serviceTracesQuery('checkout')).toBe('{ resource.service.name = "checkout" }');
  });

  it('escapes quotes so a name cannot end the string', () => {
    expect(escapeTraceQl('a"b\\c')).toBe('a\\"b\\\\c');
    expect(serviceTracesQuery('x" } || { true')).toBe('{ resource.service.name = "x\\" } || { true" }');
  });
});
