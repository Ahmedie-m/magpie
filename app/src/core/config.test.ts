import { describe, expect, it } from 'vitest';
import { BackendMode } from '../contracts';
import { parseConfig } from './config';

const valid = {
  backendMode: 'GRAFANA',
  grafanaBaseUrl: '',
  environment: 'production',
  dataSources: { metrics: 'mimir', logs: 'loki', traces: 'tempo', profiles: 'pyroscope' },
};

describe('parseConfig', () => {
  it('defaults branding and accepts a name and logo', () => {
    expect(parseConfig(valid).branding).toEqual({ productName: 'Magpie' });
    expect(parseConfig({ ...valid, branding: { productName: 'Acme Observe', logoUrl: 'logo.svg' } }).branding).toEqual({
      productName: 'Acme Observe',
      logoUrl: 'logo.svg',
    });
    expect(() => parseConfig({ ...valid, branding: 'x' })).toThrow(/branding/);
  });

  it('accepts a valid config', () => {
    expect(parseConfig(valid).backendMode).toBe(BackendMode.GRAFANA);
  });

  it('defaults grafanaBaseUrl to same origin', () => {
    const rest: Record<string, unknown> = { ...valid };
    delete rest['grafanaBaseUrl'];
    expect(parseConfig(rest).grafanaBaseUrl).toBe('');
  });

  it.each([
    [null, /root/],
    [[], /root/],
    [{ ...valid, backendMode: 'OTHER' }, /backendMode/],
    [{ ...valid, environment: '' }, /environment/],
    [{ ...valid, dataSources: 'x' }, /dataSources/],
    [{ ...valid, dataSources: { ...valid.dataSources, logs: 3 } }, /logs/],
  ])('rejects %j', (input, message) => {
    expect(() => parseConfig(input)).toThrow(message);
  });
});
