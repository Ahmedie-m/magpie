// Traces from Tempo through Grafana's /api/ds/query. No React.
import {
  Completeness,
  SpanStatus,
  type Attribute,
  type Span,
  type TimeWindow,
  type Trace,
  type TraceSummary,
} from '../contracts';
import type { DataFrame, DsQuery, GrafanaClient } from './grafanaClient';
import { normalizeTraceId, serviceTracesQuery } from './traceql';

// Tempo's query model: queryType "traceId" for one trace, "traceql" with tableType "traces" for search.
export const traceByIdQuery = (refId: string, uid: string, traceId: string): DsQuery => ({
  refId,
  datasource: { uid },
  queryType: 'traceId',
  query: traceId,
});

export const traceSearchQuery = (refId: string, uid: string, traceql: string, limit: number): DsQuery => ({
  refId,
  datasource: { uid },
  queryType: 'traceql',
  query: traceql,
  limit,
  tableType: 'traces',
});

function column(frame: DataFrame, name: string): unknown[] {
  const index = frame.schema.fields.findIndex((f) => f.name === name);
  return index === -1 ? [] : (frame.data.values[index] ?? []);
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : value === undefined || value === null ? '' : JSON.stringify(value);
}

function attributes(value: unknown): Attribute[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((a): a is { key: unknown; value: unknown } => typeof a === 'object' && a !== null && 'key' in a)
    .map((a) => ({ key: text(a.key), value: typeof a.value === 'string' ? a.value : text(a.value) }));
}

const STATUS: Record<number, SpanStatus> = { 0: SpanStatus.UNSET, 1: SpanStatus.OK, 2: SpanStatus.ERROR };

/** Orders spans parents first, children by start time, and sets each span's depth. */
export function treeOrder(spans: Omit<Span, 'depth'>[]): Span[] {
  const ids = new Set(spans.map((s) => s.spanId));
  const children = new Map<string, Omit<Span, 'depth'>[]>();
  const roots: Omit<Span, 'depth'>[] = [];
  for (const span of spans) {
    const parent = span.parentSpanId;
    if (parent === undefined || !ids.has(parent)) roots.push({ ...span, parentSpanId: undefined });
    else children.set(parent, [...(children.get(parent) ?? []), span]);
  }
  const byStart = (a: { startMs: number }, b: { startMs: number }) => a.startMs - b.startMs;
  const ordered: Span[] = [];
  const visit = (span: Omit<Span, 'depth'>, depth: number) => {
    ordered.push({ ...span, depth });
    for (const child of (children.get(span.spanId) ?? []).sort(byStart)) visit(child, depth + 1);
  };
  for (const root of roots.sort(byStart)) visit(root, 0);
  return ordered;
}

/** Maps Grafana's Trace frame (one row per span) to a Trace. Undefined when the frame has no spans. */
export function frameToTrace(frame: DataFrame | undefined): Trace | undefined {
  if (frame === undefined) return undefined;
  const spanIds = column(frame, 'spanID');
  if (spanIds.length === 0) return undefined;
  const raw = spanIds.map((id, i) => {
    const parent = text(column(frame, 'parentSpanID')[i]);
    return {
      spanId: text(id),
      parentSpanId: parent === '' ? undefined : parent,
      service: text(column(frame, 'serviceName')[i]),
      name: text(column(frame, 'operationName')[i]),
      kind: text(column(frame, 'kind')[i]),
      status: STATUS[Number(column(frame, 'statusCode')[i])] ?? SpanStatus.UNSET,
      statusMessage: text(column(frame, 'statusMessage')[i]),
      startMs: Number(column(frame, 'startTime')[i]),
      durationMs: Number(column(frame, 'duration')[i]),
      attributes: attributes(column(frame, 'tags')[i]),
      resource: attributes(column(frame, 'serviceTags')[i]),
    };
  });
  const spans = treeOrder(raw);
  const startMs = Math.min(...spans.map((s) => s.startMs));
  const endMs = Math.max(...spans.map((s) => s.startMs + s.durationMs));
  const root = spans[0];
  const custom = frame.schema.meta?.['custom'] as { partial?: unknown } | undefined;
  return {
    traceId: normalizeTraceId(text(column(frame, 'traceID')[0])) ?? text(column(frame, 'traceID')[0]),
    startMs,
    durationMs: endMs - startMs,
    rootService: root?.service ?? '',
    rootName: root?.name ?? '',
    services: [...new Set(spans.map((s) => s.service))].sort(),
    spans,
    completeness: custom?.partial === true ? Completeness.PARTIAL : Completeness.COMPLETE,
  };
}

/** Maps Grafana's Traces search frame to summaries, newest first. */
export function frameToTraceSummaries(frame: DataFrame | undefined): TraceSummary[] {
  if (frame === undefined) return [];
  return column(frame, 'traceID')
    .map((id, i) => ({
      traceId: normalizeTraceId(text(id)) ?? text(id),
      startMs: Number(column(frame, 'startTime')[i]),
      durationMs: Number(column(frame, 'traceDuration')[i]),
      rootService: text(column(frame, 'traceService')[i]),
      rootName: text(column(frame, 'traceName')[i]),
    }))
    .sort((a, b) => b.startMs - a.startMs);
}

/** How far around a known trace start the lookup reaches (clock skew, long traces). */
export const TRACE_LOOKUP_PADDING_MS = 3_600_000;

/**
 * Window for a trace-by-ID lookup. Grafana's Tempo data source finds a trace only inside the query's time range
 * (verified), so a link carries the trace's start (`at`) and the lookup covers an hour either side;
 * an ID without a start (pasted into search) is looked up over the fallback window.
 */
export function traceLookupWindow(atMs: number | undefined, fallback: TimeWindow): TimeWindow {
  return atMs === undefined || !Number.isFinite(atMs)
    ? fallback
    : { fromMs: atMs - TRACE_LOOKUP_PADDING_MS, toMs: atMs + TRACE_LOOKUP_PADDING_MS };
}

/** One trace by ID within the window; undefined when Tempo has no such trace. */
export async function loadTrace(
  client: GrafanaClient,
  tracesUid: string,
  window: TimeWindow,
  traceId: string,
): Promise<Trace | undefined> {
  const id = normalizeTraceId(traceId);
  if (id === undefined) return undefined;
  const res = await client.query(window, [traceByIdQuery('trace', tracesUid, id)]);
  const result = res.results['trace'];
  // Tempo reports a missing trace as an error: "trace with id ... not found in the selected time range".
  if (result?.error !== undefined) {
    if (/not found/i.test(result.error)) return undefined;
    throw new Error(result.error);
  }
  return frameToTrace(result?.frames?.[0]);
}

/** Recent traces that include the service, newest first. */
export async function loadRecentTraces(
  client: GrafanaClient,
  tracesUid: string,
  window: TimeWindow,
  service: string,
  limit = 20,
): Promise<TraceSummary[]> {
  const res = await client.query(window, [traceSearchQuery('traces', tracesUid, serviceTracesQuery(service), limit)]);
  return frameToTraceSummaries(res.results['traces']?.frames?.[0]);
}
