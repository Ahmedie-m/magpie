import { describe, expect, it } from 'vitest';
import { DependencyKind, EdgeDirection } from '../contracts';
import { edgesFrom, kindOf, loadDependencies } from './dependencies';
import { GrafanaClient, type DataFrame, type DsQueryResponse } from './grafanaClient';

const row = (labels: Record<string, string>, value: number) => ({ labels, value });

describe('kindOf', () => {
  it('maps Tempo connection_type values', () => {
    expect(kindOf('database')).toBe(DependencyKind.DATABASE);
    expect(kindOf('messaging_system')).toBe(DependencyKind.MESSAGING);
    expect(kindOf('virtual_node')).toBe(DependencyKind.EXTERNAL);
    expect(kindOf(undefined)).toBe(DependencyKind.SERVICE);
    expect(kindOf('')).toBe(DependencyKind.SERVICE);
  });
});

describe('edgesFrom', () => {
  it('joins rate, failures and p95 per edge, busiest first, skipping empty and idle edges', () => {
    const edges = edgesFrom(
      EdgeDirection.DOWNSTREAM,
      'server',
      [
        row({ server: 'payments' }, 10),
        row({ server: 'postgres', connection_type: 'database' }, 40),
        row({ server: '' }, 5),
        row({ server: 'idle' }, 0),
      ],
      [row({ server: 'payments' }, 1)],
      [row({ server: 'postgres', connection_type: 'database' }, 3.5)],
    );
    expect(edges.map((e) => e.name)).toEqual(['postgres', 'payments']);
    expect(edges[0]).toMatchObject({ kind: DependencyKind.DATABASE, errorRatePercent: 0, p95LatencyMs: 3.5 });
    expect(edges[1]?.errorRatePercent).toBe(10);
    expect(Number.isNaN(edges[1]?.p95LatencyMs)).toBe(true);
  });
});

describe('loadDependencies', () => {
  it('returns downstream then upstream edges', async () => {
    const frame = (labels: Record<string, string>, v: number): DataFrame => ({
      schema: {
        fields: [
          { name: 'Time', type: 'time' },
          { name: 'Value', type: 'number', labels },
        ],
      },
      data: { values: [[0], [v]] },
    });
    const body: DsQueryResponse = {
      results: {
        down_rate: { frames: [frame({ server: 'auth' }, 4)] },
        up_rate: { frames: [frame({ client: 'user', connection_type: 'virtual_node' }, 9)] },
      },
    };
    const client = new GrafanaClient('');
    client.query = () => Promise.resolve(body);
    const deps = await loadDependencies(client, 'm', { fromMs: 0, toMs: 1 }, 'api');
    expect(deps.map((d) => [d.direction, d.name, d.kind])).toEqual([
      [EdgeDirection.DOWNSTREAM, 'auth', DependencyKind.SERVICE],
      [EdgeDirection.UPSTREAM, 'user', DependencyKind.EXTERNAL],
    ]);
  });
});
