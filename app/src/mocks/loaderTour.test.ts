/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Every core loader that queries Grafana is called by the loader tour, so the recorder covers it.
// Loaders are found, not listed: every exported function named load* in src/core whose first parameter is the
// Grafana client. Loaders of static files (loadEntities reads catalog.json) take a URL and are not Grafana queries.
const modules = import.meta.glob<Record<string, unknown>>(['../core/*.ts', '!../core/*.test.ts'], { eager: true });

function grafanaLoaders(): string[] {
  return Object.values(modules)
    .flatMap((m) => Object.entries(m))
    .filter(([name, value]) => /^load[A-Z]/.test(name) && typeof value === 'function')
    .filter(([, fn]) => /^(async\s+)?function\s*\w*\s*\(\s*client\b/.test(String(fn)))
    .map(([name]) => name)
    .sort();
}

describe('loader tour', () => {
  it('finds the Grafana loaders (guards the discovery itself)', () => {
    expect(grafanaLoaders()).toContain('loadCatalog');
    expect(grafanaLoaders()).not.toContain('loadEntities');
  });

  it('calls every Grafana loader in src/core', () => {
    const tour = readFileSync(new URL('./loaderTour.ts', import.meta.url), 'utf8');
    const missing = grafanaLoaders().filter((name) => !new RegExp(`\\b${name}\\(`).test(tour));
    expect(missing).toEqual([]);
  });
});
