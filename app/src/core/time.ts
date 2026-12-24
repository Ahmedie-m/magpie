// Time window handling. Relative ranges use Grafana's URL convention (from=now-1h).
import type { TimeWindow } from '../contracts';

const UNIT_MS = { m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 } as const;
type Unit = keyof typeof UNIT_MS;

export const TIME_PRESETS = ['15m', '1h', '4h', '1d', '2d', '1w'] as const;
export const DEFAULT_RANGE = '1h';
const DEFAULT_RANGE_MS = 3_600_000;

const RELATIVE = /^(\d+)\s*(m|h|d|w)$/i;

/** Parse "15m", "4h", "2d", "1w". Returns undefined for anything else. */
export function parseRelative(text: string): number | undefined {
  const match = RELATIVE.exec(text.trim());
  if (!match) return undefined;
  const [, amount, unit] = match;
  const ms = Number(amount) * UNIT_MS[(unit ?? '').toLowerCase() as Unit];
  return ms > 0 ? ms : undefined;
}

/** Window ending now for a relative range; falls back to the default range. */
export function windowFor(range: string, nowMs: number): TimeWindow {
  const span = parseRelative(range) ?? DEFAULT_RANGE_MS;
  return { fromMs: nowMs - span, toMs: nowMs };
}

/** Window for a relative range ending at the current time. */
export function windowEndingNow(range: string): TimeWindow {
  return windowFor(range, Date.now());
}

/** Human label for a relative range: "Past 1 hour". */
export function describeRange(range: string): string {
  const match = RELATIVE.exec(range.trim());
  if (!match) return range;
  const [, amount, unit] = match;
  const names: Record<Unit, string> = { m: 'minute', h: 'hour', d: 'day', w: 'week' };
  const n = Number(amount);
  const name = names[(unit ?? 'h').toLowerCase() as Unit];
  return `Past ${n} ${name}${n === 1 ? '' : 's'}`;
}

/** Step for range queries: about 60 points per window, never under 15s. */
export function stepMs(window: TimeWindow): number {
  return Math.max(15_000, Math.round((window.toMs - window.fromMs) / 60 / 15_000) * 15_000);
}
