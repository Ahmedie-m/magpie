#!/usr/bin/env node
// Puts demo fixtures in app/demo/fixtures (git-ignored):
// 1. responses recorded from a real Grafana, from the recorded-fixtures branch (written by the e2e workflow);
// 2. otherwise synthetic ones, recorded through the app's own loaders.
// Usage: node scripts/fixtures.mjs [--synthetic]
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const target = 'app/demo/fixtures';
const git = (...args) => execFileSync('git', args, { cwd: root, stdio: 'pipe' }).toString();

if (!process.argv.includes('--synthetic')) {
  try {
    git('fetch', '--depth=1', 'origin', 'recorded-fixtures');
    git('restore', '--source=FETCH_HEAD', '--worktree', '--', target);
    console.log('Fixtures from the recorded-fixtures branch (recorded from Grafana).');
    process.exit(0);
  } catch {
    console.log('No recorded-fixtures branch reachable; recording synthetic fixtures instead.');
  }
}
if (existsSync(join(root, target, 'ds-query', 'index.json')) && !process.argv.includes('--synthetic')) {
  console.log('Keeping existing local fixtures.');
  process.exit(0);
}
const result = spawnSync('node', [join(root, 'scripts', 'record-fixtures.mjs')], { cwd: root, stdio: 'inherit' });
process.exit(result.status ?? 1);
