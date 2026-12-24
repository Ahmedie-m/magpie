import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import type { HtmlTagDescriptor } from 'vite';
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

// What a chat or social site shows for a link to the public demo. Only the demo has a public address.
const DEMO_URL = 'https://ahmedie-m.github.io/magpie/';
const og = (property: string, content: string): HtmlTagDescriptor => ({
  tag: 'meta',
  attrs: { property, content },
  injectTo: 'head',
});
const LINK_PREVIEW = [
  og('og:type', 'website'),
  og('og:title', 'Magpie demo'),
  og('og:description', 'A service-first interface for the Grafana LGTM stack. Live demo, no Grafana needed.'),
  og('og:url', DEMO_URL),
  og('og:image', 'https://raw.githubusercontent.com/Ahmedie-m/magpie/main/docs/brand/social-preview.png'),
];

// Base path: '/u/' behind Grafana; '/magpie/' for the GitHub Pages demo.
// Override with BASE_PATH at build time.
export default defineConfig(({ mode }) => ({
  base: process.env.BASE_PATH ?? (mode === 'demo' ? '/magpie/' : '/u/'),
  publicDir: mode === 'demo' ? 'demo' : 'public',
  plugins: [react(), { name: 'link-preview', transformIndexHtml: () => (mode === 'demo' ? LINK_PREVIEW : []) }],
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
