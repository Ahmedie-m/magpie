import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ADMIN_ITEMS, DATA_ITEMS, PRODUCT_AREAS, type NavEntry } from './navigation';

const app = readFileSync('src/app/App.tsx', 'utf8');
const pages = [...app.matchAll(/path="(\/[^"]+)"/g)].map((m) => m[1]);

const entries: NavEntry[] = [
  ...PRODUCT_AREAS.flatMap((area) => [area, ...area.highlights, ...area.configure]),
  ...DATA_ITEMS,
  ...ADMIN_ITEMS,
];

describe('sidebar navigation', () => {
  it('links only to pages that exist, so no link ends at a placeholder', () => {
    const links = entries.flatMap((entry) => (entry.to === undefined ? [] : [entry.to]));
    expect(links.length).toBeGreaterThan(0);
    for (const link of links) expect(pages).toContain(link);
  });
});
