#!/usr/bin/env node
// Records demo fixtures by running the app's loaders through app/src/mocks/record.test.ts.
// Without GRAFANA_URL the synthetic source is used; with it, responses come straight from that Grafana.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..', 'app');
// vitest's own entry run with this Node, not npx: Windows cannot spawn npx without a shell.
const vitest = join(app, 'node_modules', 'vitest', 'vitest.mjs');
const result = spawnSync(process.execPath, [vitest, 'run', 'src/mocks/record.test.ts'], {
  cwd: app,
  stdio: 'inherit',
  env: { ...process.env, RECORD_FIXTURES: 'RECORD' },
});
process.exit(result.status ?? 1);
