import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceType, Tier } from '../contracts';
import { loadEntities, parseEntities } from './entities';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('parseEntities', () => {
  it('keeps valid fields and reports invalid ones without throwing', () => {
    const result = parseEntities({
      entities: [
        { service: 'checkout', team: 'payments', type: 'WEB', tier: 'TIER_1', runbook: 'https://x', extra: 1 },
        { service: 'auth', type: 'SPACESHIP', tier: 'TOP' },
        { team: 'nobody' },
        'junk',
      ],
    });
    expect(result.entities).toEqual([
      { service: 'checkout', team: 'payments', type: ServiceType.WEB, tier: Tier.TIER_1, runbook: 'https://x' },
      { service: 'auth' },
    ]);
    expect(result.problems).toHaveLength(4);
  });

  it('rejects a file without an entities array', () => {
    expect(parseEntities({}).problems).toEqual(['catalog.json: "entities" must be an array']);
    expect(parseEntities(null).entities).toEqual([]);
  });
});

describe('loadEntities', () => {
  it('treats 404 as no data and other failures as a problem', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 404 })));
    expect(await loadEntities('/catalog.json')).toEqual({ entities: [], problems: [] });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('', { status: 500 })));
    expect((await loadEntities('/catalog.json')).problems).toEqual(['catalog.json: HTTP 500']);
  });

  it('parses a served file', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ entities: [{ service: 'a' }] }), { status: 200 })),
    );
    expect((await loadEntities('/catalog.json')).entities).toEqual([{ service: 'a' }]);
  });
});
