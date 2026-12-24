// Fixture recorder and replay check. Runs the loader tour and saves every /api/ds/query
// response as JSON, or replays it against recorded fixtures and lists queries they do not answer.
// Skipped in normal test runs. Run through scripts/record-fixtures.mjs and scripts/check-fixtures.mjs:
//   synthetic source:  node scripts/record-fixtures.mjs
//   real Grafana:      GRAFANA_URL=... GRAFANA_TOKEN=... GRAFANA_METRICS_UID=... node scripts/record-fixtures.mjs
/// <reference types="node" />
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { TimeWindow } from '../contracts';
import { GrafanaClient, type DsQuery, type DsQueryResponse } from '../core/grafanaClient';
import { windowFor } from '../core/time';
import { fixtureKey } from './fixtureKey';
import { loaderTour } from './loaderTour';
import { syntheticQuery } from './synthetic';

const env = process.env;
const OUT = fileURLToPath(new URL('../../demo/fixtures/ds-query/', import.meta.url));
const REAL = env['GRAFANA_URL'] !== undefined && env['GRAFANA_URL'] !== '';

class RecordingClient extends GrafanaClient {
  readonly recorded = new Map<string, DsQueryResponse>();

  override async query(window: TimeWindow, queries: DsQuery[]): Promise<DsQueryResponse> {
    const response = REAL
      ? await super.query(window, queries)
      : syntheticQuery({ from: String(window.fromMs), to: String(window.toMs), queries });
    this.recorded.set(fixtureKey(queries), response);
    return response;
  }
}

// The tour runs one query after another (catalog, every service, every listed trace): minutes against a real Grafana.
const TOUR_TIMEOUT_MS = 600_000;

/** Data source uids of the Grafana being recorded; the demo's own uids by default (demo/config.json). */
const uids = () => ({
  metrics: env['GRAFANA_METRICS_UID'] ?? 'demo-metrics',
  traces: env['GRAFANA_TRACES_UID'] ?? 'demo-traces',
});

describe.skipIf(env['RECORD_FIXTURES'] !== 'RECORD')('record demo fixtures', () => {
  it(
    'records every loader response',
    async () => {
      const client = new RecordingClient(
        env['GRAFANA_URL'] ?? '',
        env['GRAFANA_TOKEN'] ? { Authorization: `Bearer ${env['GRAFANA_TOKEN']}` } : {},
      );
      const now = Date.now();
      const window = windowFor('1h', now);

      expect(await loaderTour(client, uids(), window, 'demo')).toBeGreaterThan(0);

      rmSync(OUT, { recursive: true, force: true });
      mkdirSync(OUT, { recursive: true });
      for (const [key, body] of client.recorded) writeFileSync(join(OUT, `${key}.json`), JSON.stringify(body));
      writeFileSync(
        join(OUT, 'index.json'),
        JSON.stringify(
          { recordedToMs: now, source: REAL ? 'grafana' : 'synthetic', keys: [...client.recorded.keys()].sort() },
          null,
          2,
        ) + '\n',
      );
    },
    TOUR_TIMEOUT_MS,
  );
});

/** Answers only from recorded fixtures, and notes every query they do not answer. */
class ReplayClient extends GrafanaClient {
  readonly missing = new Set<string>();
  private readonly keys: ReadonlySet<string>;
  constructor(keys: ReadonlySet<string>) {
    super('', {});
    this.keys = keys;
  }
  override query(_window: TimeWindow, queries: DsQuery[]): Promise<DsQueryResponse> {
    const key = fixtureKey(queries);
    if (!this.keys.has(key)) {
      this.missing.add(`${key} (${queries.map((q) => q.refId).join(', ')})`);
      return Promise.resolve({ results: {} });
    }
    const body = readFileSync(join(OUT, `${key}.json`), 'utf8');
    return Promise.resolve(JSON.parse(body) as DsQueryResponse);
  }
}

describe.skipIf(env['CHECK_FIXTURES'] !== 'CHECK')('recorded fixtures answer every loader query', () => {
  it(
    'replays the loader tour against the fixtures',
    async () => {
      const index = JSON.parse(readFileSync(join(OUT, 'index.json'), 'utf8')) as {
        recordedToMs: number;
        keys: string[];
      };
      const client = new ReplayClient(new Set(index.keys));
      const services = await loaderTour(client, uids(), windowFor('1h', index.recordedToMs), 'demo');
      expect(services).toBeGreaterThan(0);
      expect([...client.missing]).toEqual([]);
    },
    TOUR_TIMEOUT_MS,
  );
});
