// Stable key for a Grafana /api/ds/query request: the same queries always map to the same fixture
// file, whatever the time window. Shared by the demo backend and the fixture recorder.

interface KeyedQuery {
  refId: string;
  expr?: unknown;
  instant?: unknown;
  range?: unknown;
  queryType?: unknown;
  query?: unknown;
  limit?: unknown;
  tableType?: unknown;
}

// Tempo's query model. Added to a query's entry only when present, so Prometheus keys stay the same.
const TEMPO_FIELDS = ['queryType', 'query', 'limit', 'tableType'] as const;

function entry(q: KeyedQuery): unknown[] {
  const base: unknown[] = [q.refId, q.expr ?? null, q.instant ?? null, q.range ?? null];
  return TEMPO_FIELDS.some((f) => q[f] !== undefined) ? [...base, ...TEMPO_FIELDS.map((f) => q[f] ?? null)] : base;
}

/** FNV-1a 32-bit over the canonical JSON of the queries, as 8 hex digits. */
export function fixtureKey(queries: readonly KeyedQuery[]): string {
  const canonical = JSON.stringify([...queries].sort((a, b) => a.refId.localeCompare(b.refId)).map(entry));
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

/** Shift every value of every time field by deltaMs, so recorded data ends at "now". */
export function rebaseTimes<T extends { results: Record<string, { frames?: unknown[] }> }>(
  body: T,
  deltaMs: number,
): T {
  for (const result of Object.values(body.results)) {
    for (const frame of (result.frames ?? []) as {
      schema: { meta?: { preferredVisualisationType?: string }; fields: { name?: string; type?: string }[] };
      data: { values: unknown[][] };
    }[]) {
      // Tempo's Trace frame carries span start times as a number field, startTime in epoch ms.
      const trace = frame.schema.meta?.preferredVisualisationType === 'trace';
      frame.schema.fields.forEach((field, i) => {
        const column = frame.data.values[i];
        const isTime = field.type === 'time' || (trace && field.name === 'startTime');
        if (isTime && column) frame.data.values[i] = column.map((t) => Number(t) + deltaMs);
      });
    }
  }
  return body;
}
