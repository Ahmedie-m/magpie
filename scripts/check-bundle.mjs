#!/usr/bin/env node
// Production bundles must not contain MSW. What the first screen loads (the scripts,
// module preloads and styles dist/index.html references) stays within app/package.json's bundleBudget.
// Usage: node scripts/check-bundle.mjs app/dist
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';

const dir = process.argv[2];
if (!dir) {
  console.error('usage: check-bundle.mjs <dist dir>');
  process.exit(2);
}

const offenders = [];
const walk = (d) => {
  for (const name of readdirSync(d)) {
    const path = join(d, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name === 'mockServiceWorker.js') offenders.push(`${path}: MSW worker file present`);
    else if (name.endsWith('.js') && readFileSync(path, 'utf8').includes('[MSW]')) offenders.push(`${path}: MSW code`);
  }
};
walk(dir);

// First load: every local script, module preload and stylesheet index.html references, gzipped as served.
const html = readFileSync(join(dir, 'index.html'), 'utf8');
const firstLoad = [...html.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="([^"]+\.(?:js|css))"/g)]
  .map((m) => m[1])
  .filter((ref) => !/^[a-z]+:/i.test(ref));
// The deploy base path varies, so match each reference to the dist file whose path ends it.
const files = [];
const list = (d, rel) => {
  for (const name of readdirSync(d)) {
    const path = join(d, name);
    if (statSync(path).isDirectory()) list(path, `${rel}${name}/`);
    else files.push({ path, rel: `/${rel}${name}` });
  }
};
list(dir, '');
const firstLoadKiB = firstLoad.reduce((sum, ref) => {
  const file = files.find((f) => new URL(ref, 'http://x/').pathname.endsWith(f.rel));
  if (!file) offenders.push(`index.html references ${ref}, which is not in ${dir}`);
  return file ? sum + gzipSync(readFileSync(file.path)).length / 1024 : sum;
}, 0);
const { bundleBudget } = JSON.parse(readFileSync(join(dirname(dir), 'package.json'), 'utf8'));
const budget = bundleBudget?.firstLoadGzipKiB;
if (typeof budget !== 'number') offenders.push('app/package.json: bundleBudget.firstLoadGzipKiB is missing');
else if (firstLoadKiB > budget) {
  offenders.push(`first load is ${firstLoadKiB.toFixed(1)} KiB gzipped, over the ${budget} KiB budget`);
}

if (offenders.length > 0) {
  console.error(offenders.join('\n'));
  process.exit(1);
}
console.log(
  `Bundle check passed: no mocks; first load ${firstLoadKiB.toFixed(1)} of ${budget} KiB gzipped (${firstLoad.length} files).`,
);
