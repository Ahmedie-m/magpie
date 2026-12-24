#!/usr/bin/env node
// Records demo fixtures from a real Grafana on this machine, and runs the supported-Grafana matrix:
// the deploy/e2e stack (data backends from the pinned grafana/otel-lgtm, Grafana as its own
// grafana/grafana container), traffic from scripts/loadgen, a Viewer token, then the fixture recorder, which runs the
// loader tour and fails if a loader fails or finds no services. Versions come from deploy/grafana-versions.json.
// Needs Docker. Writes app/demo/fixtures (git-ignored); check with `node scripts/check-fixtures.mjs`.
//   node scripts/record-local.mjs             record with the definition's recording minor
//   node scripts/record-local.mjs --matrix    run every supported minor against the same data; the recording minor
//                                             runs last, so its fixtures are the ones kept
//   GRAFANA_VERSION=13.2 node scripts/record-local.mjs    one chosen minor
//   --keep leaves the stack up. DURATION_S and RPS tune the traffic (defaults match the e2e workflow).
// DOCKER names the docker command when it is not `docker`, for example Docker Engine inside WSL2 without Docker
// Desktop: DOCKER="wsl -d Ubuntu docker" (wsl starts in this folder, and WSL forwards the containers' ports to
// Windows localhost; raise WSL's instanceIdleTimeout, or WSL stops the containers after 15 s).
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const versions = JSON.parse(readFileSync(join(root, 'deploy', 'grafana-versions.json'), 'utf8'));
const [dockerCommand = 'docker', ...dockerArgs] = (process.env.DOCKER ?? 'docker').split(' ').filter(Boolean);
// A path relative to the repository root, so it also resolves inside WSL.
const compose = [...dockerArgs, 'compose', '-f', 'deploy/e2e/compose.yaml'];
const grafana = 'http://localhost:3000';
const admin = {
  Authorization: `Basic ${Buffer.from('admin:admin').toString('base64')}`,
};

const minors = process.argv.includes('--matrix')
  ? [...versions.supported.map((s) => s.minor).filter((m) => m !== versions.recordWith), versions.recordWith]
  : [process.env.GRAFANA_VERSION ?? versions.recordWith];

function run(command, args, options = {}) {
  console.log(`> ${[command, ...args].join(' ')}`);
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) throw new Error(`${command} exited with ${result.status ?? result.signal}`);
}

function stack(grafanaVersion, args) {
  run(dockerCommand, [...compose, ...args], {
    cwd: root,
    env: {
      ...process.env,
      OTEL_LGTM_VERSION: versions.otelLgtm,
      GRAFANA_VERSION: grafanaVersion,
      // wsl.exe passes only the variables WSLENV lists into Linux; ignored by Docker elsewhere.
      WSLENV: [process.env.WSLENV, 'OTEL_LGTM_VERSION', 'GRAFANA_VERSION'].filter(Boolean).join(':'),
    },
  });
}

async function grafanaPost(path, body) {
  const res = await fetch(`${grafana}${path}`, {
    method: 'POST',
    headers: { ...admin, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`POST ${path}: ${res.status} ${await res.text()}`);
  return res.json();
}

// Healthy inside Docker is not yet reachable from here when ports are forwarded (WSL2), so wait from this side.
async function reachable(url, accept = () => true) {
  for (let attempt = 0; attempt < 120; attempt++) {
    try {
      const res = await fetch(url);
      if (accept(await res.text())) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error(`${url} not ready after 120 s`);
}

const loadgen = join(root, 'scripts', 'loadgen');
// npm's own CLI run with this Node: Windows cannot spawn the npm shim without a shell.
const npm = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js');
if (!existsSync(join(loadgen, 'node_modules')))
  run(process.execPath, [npm, 'ci', '--no-audit', '--no-fund'], {
    cwd: loadgen,
  });

const results = [];
stack(minors[0], ['up', '-d', '--wait']);
try {
  await reachable('http://localhost:4318/');
  run(process.execPath, [join(loadgen, 'index.mjs')], {
    env: {
      ...process.env,
      OTLP_ENDPOINT: 'http://localhost:4318',
      DURATION_S: process.env.DURATION_S ?? '240',
      RPS: process.env.RPS ?? '25',
      // The recorder and the demo show environment "demo", so the traffic carries the same label.
      ENVIRONMENT: 'demo',
    },
  });
  console.log("Waiting 45 s for Tempo's metrics-generator to flush to Prometheus");
  await new Promise((resolve) => setTimeout(resolve, 45_000));

  for (const minor of minors) {
    // Recreates only the Grafana container; the data in the backends stays.
    stack(minor, ['up', '-d', '--wait', 'grafana']);
    await reachable(`${grafana}/api/health`, (body) => body.includes(`"version": "${minor}.`));
    const health = await (await fetch(`${grafana}/api/health`)).text();
    const version = JSON.parse(health).version;
    const account = await grafanaPost('/api/serviceaccounts', {
      name: `record-local-${Date.now()}`,
      role: 'Viewer',
    });
    const { key } = await grafanaPost(`/api/serviceaccounts/${account.id}/tokens`, { name: 'record-local' });
    try {
      run(process.execPath, [join(root, 'scripts', 'record-fixtures.mjs')], {
        env: {
          ...process.env,
          GRAFANA_URL: grafana,
          GRAFANA_TOKEN: key,
          GRAFANA_METRICS_UID: 'prometheus',
          GRAFANA_TRACES_UID: 'tempo',
        },
      });
      writeFileSync(join(root, 'app', 'demo', 'fixtures', 'ds-query', 'grafana-health.json'), health);
      results.push(`Grafana ${version}: passed`);
    } catch (error) {
      results.push(`Grafana ${version}: FAILED (${error.message})`);
    }
  }
} finally {
  if (!process.argv.includes('--keep')) stack(minors[0], ['down']);
}
console.log(`\n${results.join('\n')}`);
if (results.some((r) => r.includes('FAILED'))) process.exit(1);
console.log('Recorded. Check with: node scripts/check-fixtures.mjs');
