#!/usr/bin/env node
// Repository rule checks that no linter covers. Run from the repo root or app/: node scripts/check.mjs
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', '.git']);
const SKIP_FILES = new Set(['package-lock.json', 'mockServiceWorker.js', 'LICENSE']);
const TEXT = /\.(md|ts|tsx|js|mjs|cjs|json|ya?ml|css|html|txt)$/;

function* walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP_DIRS.has(name) || SKIP_FILES.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* walk(path);
    else if (TEXT.test(name)) yield path;
  }
}

const problems = [];
const EM_DASH = '\u2014';

for (const file of walk(root)) {
  const rel = relative(root, file);
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    if (line.includes(EM_DASH)) problems.push(`${rel}:${i + 1} em dash (project rule: none in any file)`);
    // Only the detection and PromQL modules (and the synthetic source, tests) name span metrics.
    if (
      rel.startsWith('app/src/') &&
      !/^app\/src\/(core\/(capabilities|promql)\.ts|mocks\/)/.test(rel) &&
      !/\.test\.tsx?$/.test(rel) &&
      !rel.endsWith('testProfiles.ts') &&
      /traces_(spanmetrics|span_metrics|service_graph)_/.test(line)
    ) {
      problems.push(`${rel}:${i + 1} span metric name outside core/capabilities.ts or core/promql.ts`);
    }
    if (rel.startsWith('app/src/contracts/') && /\bboolean\b/.test(line) && !line.trim().startsWith('//')) {
      problems.push(`${rel}:${i + 1} boolean in a contract`);
    }
  });
}

// LF everywhere: without this, a Windows checkout gets CRLF and format:check fails on every file.
const attrs = join(root, '.gitattributes');
if (!existsSync(attrs) || !/^\* text=auto eol=lf$/m.test(readFileSync(attrs, 'utf8'))) {
  problems.push('.gitattributes must contain "* text=auto eol=lf" (Windows runners check out CRLF otherwise)');
}

if (problems.length > 0) {
  console.error(problems.join('\n'));
  console.error(`\n${problems.length} rule violation(s).`);
  process.exit(1);
}
console.log('Repository rule checks passed.');
