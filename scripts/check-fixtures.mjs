#!/usr/bin/env node
// The public demo must show data recorded from a real Grafana. Fails when fixtures are synthetic, or
// when a loader sends a query the fixtures do not answer, found by replaying the loader tour.
// Usage: node scripts/check-fixtures.mjs [--allow-synthetic]
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const index = JSON.parse(
  readFileSync(join(root, "app/demo/fixtures/ds-query/index.json"), "utf8"),
);
const missing = index.keys.filter((key) => {
  try {
    readFileSync(join(root, `app/demo/fixtures/ds-query/${key}.json`));
    return false;
  } catch {
    return true;
  }
});
if (missing.length > 0) {
  console.error(
    `Fixtures listed in index.json but missing: ${missing.join(", ")}`,
  );
  process.exit(1);
}
if (index.source !== "grafana" && !process.argv.includes("--allow-synthetic")) {
  console.error(
    `Demo fixtures come from "${index.source}", not a real Grafana. Merge the recorded-fixtures branch first.`,
  );
  process.exit(1);
}
// vitest's own entry run with this Node, not npx: Windows cannot spawn npx without a shell.
const app = join(root, "app");
const replay = spawnSync(
  process.execPath,
  [
    join(app, "node_modules", "vitest", "vitest.mjs"),
    "run",
    "src/mocks/record.test.ts",
  ],
  {
    cwd: app,
    stdio: "inherit",
    env: { ...process.env, CHECK_FIXTURES: "CHECK" },
  },
);
if (replay.status !== 0) {
  console.error(
    "Some loader queries have no recorded fixture. Re-record: node scripts/record-fixtures.mjs",
  );
  process.exit(1);
}
console.log(
  `Fixtures OK: ${index.keys.length} responses from ${index.source}, and they answer every loader query.`,
);
