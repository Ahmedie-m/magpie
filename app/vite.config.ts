import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// Where the demo's fixtures came from ('grafana' or 'synthetic'), so the demo banner says what it shows.
function fixtureSource(): string {
  try {
    const index = JSON.parse(readFileSync('demo/fixtures/ds-query/index.json', 'utf8')) as { source?: string };
    return index.source ?? 'synthetic';
  } catch {
    return 'synthetic';
  }
}

// Base path: '/u/' behind Grafana; '/magpie/' for the GitHub Pages demo.
// Override with BASE_PATH at build time.
export default defineConfig(({ mode }) => ({
  base: process.env.BASE_PATH ?? (mode === 'demo' ? '/magpie/' : '/u/'),
  publicDir: mode === 'demo' ? 'demo' : 'public',
  plugins: [react()],
  define: { 'import.meta.env.VITE_FIXTURE_SOURCE': JSON.stringify(mode === 'demo' ? fixtureSource() : '') },
  build: { sourcemap: true },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/core/**/*.ts'],
      exclude: ['src/**/*.test.ts'],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
}));
