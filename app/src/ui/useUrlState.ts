// The one place that reads and writes URL state (filters, time window, tabs, sorting). Pages call
// this hook instead of react-router's useSearchParams, so links stay shareable and the rules live in one file.
import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/** A change to URL state: a value sets the key, a list is stored comma-separated, '' or [] removes the key. */
export type UrlPatch = Readonly<Record<string, string | readonly string[]>>;

export interface UrlState {
  /** The key's value, or the fallback when it is absent. */
  get: (key: string, fallback: string) => string;
  /** A comma-separated key as a list (empty when absent). */
  getList: (key: string) => string[];
  /** The key's value when it is one of the enum's values, otherwise the fallback (URLs are user input). */
  getOneOf: <T extends string>(key: string, values: Readonly<Record<string, T>>, fallback: T) => T;
  /** Applies a patch, keeping every other key; replaces the history entry (filters are not navigation). */
  set: (patch: UrlPatch) => void;
}

export function applyPatch(current: URLSearchParams, patch: UrlPatch): URLSearchParams {
  const next = new URLSearchParams(current);
  for (const [key, value] of Object.entries(patch)) {
    const text = typeof value === 'string' ? value : value.join(',');
    if (text === '') next.delete(key);
    else next.set(key, text);
  }
  return next;
}

export function oneOf<T extends string>(value: string | null, values: Readonly<Record<string, T>>, fallback: T): T {
  return Object.values(values).find((v) => v === value) ?? fallback;
}

export function useUrlState(): UrlState {
  const [params, setParams] = useSearchParams();
  const set = useCallback(
    (patch: UrlPatch) => {
      setParams((current) => applyPatch(current, patch), { replace: true });
    },
    [setParams],
  );
  return useMemo(
    () => ({
      get: (key, fallback) => params.get(key) ?? fallback,
      getList: (key) => (params.get(key) ?? '').split(',').filter((v) => v !== ''),
      getOneOf: (key, values, fallback) => oneOf(params.get(key), values, fallback),
      set,
    }),
    [params, set],
  );
}
