// Thin client for Grafana's HTTP API. No React imports.
import type { TimeWindow } from '../contracts';
import { request } from './net';

export interface DsQuery {
  refId: string;
  datasource: { uid: string };
  [field: string]: unknown;
}

/** A field of a Grafana data frame (wire format of /api/ds/query). */
export interface FrameField {
  name: string;
  type?: string;
  typeInfo?: { frame: string };
  labels?: Record<string, string>;
  config?: Record<string, unknown>;
}

/** A Grafana data frame as returned by /api/ds/query. */
export interface DataFrame {
  schema: { refId?: string; meta?: Record<string, unknown>; fields: FrameField[] };
  data: { values: unknown[][] };
}

export interface DsQueryResponse {
  results: Record<string, { status?: number; frames?: DataFrame[]; error?: string }>;
}

/** One labelled time series: points as [epoch ms, value]. */
export interface Series {
  labels: Record<string, string>;
  points: [number, number][];
}

export class GrafanaClient {
  private readonly baseUrl: string;
  private readonly headers: Record<string, string>;

  /** In the browser: same-origin session (no headers). In tools such as the fixture recorder: a service account token. */
  constructor(baseUrl: string, headers: Record<string, string> = {}) {
    this.baseUrl = baseUrl;
    this.headers = headers;
  }

  /** POST /api/ds/query with the user's session cookie (same origin). */
  async query(window: TimeWindow, queries: DsQuery[]): Promise<DsQueryResponse> {
    const response = await request(`${this.baseUrl}/api/ds/query`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...this.headers },
      body: JSON.stringify({ from: String(window.fromMs), to: String(window.toMs), queries }),
    });
    // When a query fails, Grafana answers 400 with each query's error in the body (verified), so a
    // body with results is returned for the loader to read; anything else is an HTTP failure.
    const body: unknown = await response.json().catch(() => undefined);
    const hasResults = typeof body === 'object' && body !== null && 'results' in body;
    if (!response.ok && !hasResults) throw new Error(`Grafana /api/ds/query failed: HTTP ${response.status}`);
    return body as DsQueryResponse;
  }
}

// Grafana's Prometheus query model takes JSON booleans for instant/range. The no-boolean rule covers our
// own type declarations, not values an external schema requires.
export const instantQuery = (refId: string, uid: string, expr: string): DsQuery => ({
  refId,
  datasource: { uid },
  expr,
  instant: true,
  range: false,
});

export const rangeQuery = (refId: string, uid: string, expr: string, intervalMs: number): DsQuery => ({
  refId,
  datasource: { uid },
  expr,
  instant: false,
  range: true,
  intervalMs,
  maxDataPoints: 120,
});

/** Read frames into labelled series (time field + first number field). */
export function framesToTimeSeries(frames: DataFrame[] | undefined): Series[] {
  if (!frames) return [];
  return frames.flatMap((frame) => {
    const fields = frame.schema.fields;
    const t = fields.findIndex((f) => f.type === 'time');
    const v = fields.findIndex((f) => f.type === 'number');
    const times = frame.data.values[t] as number[] | undefined;
    const values = frame.data.values[v] as number[] | undefined;
    const field = fields[v];
    if (!field || !values) return [];
    const points = values.map((value, i): [number, number] => [times?.[i] ?? i, value]);
    return [{ labels: field.labels ?? {}, points }];
  });
}

/** Instant reading: the last value of each series. */
export function framesToSeries(frames: DataFrame[] | undefined): { labels: Record<string, string>; value: number }[] {
  return framesToTimeSeries(frames).map((s) => ({ labels: s.labels, value: s.points.at(-1)?.[1] ?? Number.NaN }));
}
