// Layout of a trace for the flame graph and waterfall (flame graph by default, waterfall, span list).
// Pure functions, no React.
import { SpanStatus, type Span, type Trace } from '../contracts';

/** Number of categorical colour slots (ui/palette); services past it share the "other" colour. */
export const SERVICE_SLOTS = 8;
export const OTHER_SLOT = SERVICE_SLOTS;

/** Colour slot per service, in order of first appearance in the tree, so the root service always gets slot 0. */
export function serviceSlots(trace: Pick<Trace, 'spans'>): Map<string, number> {
  const slots = new Map<string, number>();
  for (const span of trace.spans) {
    if (!slots.has(span.service)) slots.set(span.service, Math.min(slots.size, OTHER_SLOT));
  }
  return slots;
}

/** A span placed on the trace's time axis: offset and width as percentages of the trace duration. */
export interface PlacedSpan {
  span: Span;
  row: number;
  leftPct: number;
  widthPct: number;
}

function place(trace: Pick<Trace, 'startMs' | 'durationMs'>, span: Span, row: number): PlacedSpan {
  const total = trace.durationMs > 0 ? trace.durationMs : 1;
  return {
    span,
    row,
    leftPct: ((span.startMs - trace.startMs) / total) * 100,
    widthPct: (span.durationMs / total) * 100,
  };
}

/** Waterfall: one row per span, in tree order. */
export function waterfallLayout(trace: Trace): PlacedSpan[] {
  return trace.spans.map((span, i) => place(trace, span, i));
}

/**
 * Flame graph: each span sits below its parent, in the first row from there where it does not overlap another span,
 * so concurrent children get rows of their own instead of drawing over each other.
 */
export function flameLayout(trace: Trace): PlacedSpan[] {
  const rowOf = new Map<string, number>();
  const busy: { from: number; to: number }[][] = [];
  const placed: PlacedSpan[] = [];
  for (const span of trace.spans) {
    const parentRow = span.parentSpanId === undefined ? -1 : (rowOf.get(span.parentSpanId) ?? -1);
    const from = span.startMs;
    const to = span.startMs + span.durationMs;
    let row = parentRow + 1;
    while ((busy[row] ?? []).some((b) => from < b.to && b.from < to)) row++;
    (busy[row] ??= []).push({ from, to });
    rowOf.set(span.spanId, row);
    placed.push(place(trace, span, row));
  }
  return placed;
}

/** Total duration of each span's direct children, by parent span ID (for exclusive time). */
function childTimes(trace: Trace): Map<string, number> {
  const childTime = new Map<string, number>();
  for (const s of trace.spans) {
    if (s.parentSpanId !== undefined)
      childTime.set(s.parentSpanId, (childTime.get(s.parentSpanId) ?? 0) + s.durationMs);
  }
  return childTime;
}

/** Share of the trace's time spent in each service's own spans, largest first (exclusive time, children removed). */
export function serviceBreakdown(trace: Trace): { service: string; selfMs: number }[] {
  const childTime = childTimes(trace);
  const self = new Map<string, number>();
  for (const s of trace.spans) {
    const own = Math.max(0, s.durationMs - (childTime.get(s.spanId) ?? 0));
    self.set(s.service, (self.get(s.service) ?? 0) + own);
  }
  return [...self].map(([service, selfMs]) => ({ service, selfMs })).sort((a, b) => b.selfMs - a.selfMs);
}

/** Span list rows: spans grouped by service and resource, with exclusive execution time. */
export interface SpanGroup {
  service: string;
  resource: string;
  spans: number;
  errors: number;
  avgMs: number;
  execMs: number;
  spanIds: string[];
}

export function spanGroups(trace: Trace): SpanGroup[] {
  const childTime = childTimes(trace);
  const groups = new Map<string, SpanGroup & { totalMs: number }>();
  for (const s of trace.spans) {
    const key = `${s.service}\u0000${s.name}`;
    const g = groups.get(key) ?? {
      service: s.service,
      resource: s.name,
      spans: 0,
      errors: 0,
      avgMs: 0,
      execMs: 0,
      spanIds: [],
      totalMs: 0,
    };
    g.spans++;
    if (s.status === SpanStatus.ERROR) g.errors++;
    g.totalMs += s.durationMs;
    g.execMs += Math.max(0, s.durationMs - (childTime.get(s.spanId) ?? 0));
    g.spanIds.push(s.spanId);
    groups.set(key, g);
  }
  return [...groups.values()].map(({ totalMs, ...g }) => ({ ...g, avgMs: totalMs / g.spans }));
}
