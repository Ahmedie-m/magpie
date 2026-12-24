// Demo backend: answers Grafana's /api/ds/query with recorded Grafana responses from JSON fixtures.
// Wraps window.fetch with MSW request handlers (no Service Worker: works on any base path and in previews).
// Never in production builds.
import { getResponse, http, HttpResponse } from 'msw';
import { windowEndingNow } from '../core/time';
import { fixtureKey, rebaseTimes } from './fixtureKey';

interface FixtureIndex {
  recordedToMs: number;
  source: string;
  keys: string[];
}

export function startDemoBackend(): void {
  const realFetch = window.fetch.bind(window);
  const base = `${import.meta.env.BASE_URL}fixtures/ds-query/`;
  let index: Promise<FixtureIndex> | undefined;
  // One end time for the whole visit, so a trace has the same start time in a list and on its own page.
  const endMs = windowEndingNow('1h').toMs;

  const handlers = [
    http.post('*/api/ds/query', async ({ request }) => {
      const body = (await request.json()) as { queries: { refId: string }[] };
      index ??= realFetch(`${base}index.json`).then((r) => r.json() as Promise<FixtureIndex>);
      const { recordedToMs, keys } = await index;
      const key = fixtureKey(body.queries);
      if (!keys.includes(key)) {
        // Grafana's shape for failed queries: 400, each query's error in its result.
        const error = `not found in the demo's recorded fixtures (${key})`;
        const results = Object.fromEntries(body.queries.map((q) => [q.refId, { error, status: 404, frames: [] }]));
        return HttpResponse.json({ results }, { status: 400 });
      }
      const file = await realFetch(`${base}${key}.json`);
      const recorded = (await file.json()) as { results: Record<string, { frames?: unknown[] }> };
      return HttpResponse.json(rebaseTimes(recorded, endMs - recordedToMs));
    }),
  ];

  window.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = new Request(input, init);
    const mocked = await getResponse(handlers, request.clone());
    return mocked ?? realFetch(request);
  };
}
