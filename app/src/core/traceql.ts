// TraceQL builders and trace ID handling (TraceQL text is built only here). No React imports.

/** Escape a value for a TraceQL double-quoted string. */
export function escapeTraceQl(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * A trace ID as Tempo's trace-by-ID query takes it: 32 lower-case hex characters. Search results drop leading
 * zeros, so shorter hex IDs are padded. Undefined for anything that is not a hex trace ID.
 */
export function normalizeTraceId(raw: string): string | undefined {
  const value = raw.trim().toLowerCase();
  return /^[0-9a-f]{1,32}$/.test(value) ? value.padStart(32, '0') : undefined;
}

/** The trace ID in raw search input: exactly 32 hex characters (W3C trace context), otherwise undefined. */
export function searchedTraceId(raw: string): string | undefined {
  return raw.trim().length === 32 ? normalizeTraceId(raw) : undefined;
}

/** Traces whose spans include the service (its root may be another service). */
export function serviceTracesQuery(service: string): string {
  return `{ resource.service.name = "${escapeTraceQl(service)}" }`;
}
