#!/usr/bin/env node
// Runs dependency-cruiser's layer rules (docs/architecture.md) from app/.
// dependency-cruiser refuses Node versions outside its engines range (for example odd majors such as 25). On those,
// this runs it under the lowest Node major the range allows, through npm's own npx, so `npm run verify` works on
// any local Node. The range is read from dependency-cruiser's package.json, checked with the semver it ships with.
// Usage (from app/): node ../scripts/arch.mjs [extra dependency-cruiser arguments]
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const pkgPath = join(process.cwd(), 'node_modules', 'dependency-cruiser', 'package.json');
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
const semver = createRequire(pkgPath)('semver');
const cli = join(dirname(pkgPath), pkg.bin.depcruise ?? pkg.bin['dependency-cruiser']);
const args = [cli, 'src', '--config', '.dependency-cruiser.cjs', ...process.argv.slice(2)];

const command = process.execPath;
let commandArgs = args;
if (!semver.satisfies(process.versions.node, pkg.engines.node)) {
  const major = semver.minVersion(pkg.engines.node).major;
  console.log(`dependency-cruiser does not support Node ${process.versions.node}; running it on Node ${major}.`);
  // npm's npx run with this Node, not the npx shim: Windows cannot spawn the shim without a shell.
  const npx = join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npx-cli.js');
  commandArgs = [npx, '-y', `node@${major}`, ...args];
}
const result = spawnSync(command, commandArgs, { stdio: 'inherit' });
process.exit(result.status ?? 1);
