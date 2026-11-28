// =============================================================================
// Build step for the host:   node build.mjs
// =============================================================================
//
// There is nothing to compile: public/ is already the finished site and is
// served as-is. This step exists so the host checks the page before it
// publishes it. It runs the test suite and exits non-zero if any check fails,
// which stops the deploy and leaves the previous version live.
//
// Built-in Node modules only. No package.json, nothing to install.
// =============================================================================

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repo = path.dirname(fileURLToPath(import.meta.url));

const result = spawnSync(process.execPath, ["--test"], { cwd: repo, stdio: "inherit" });

if (result.error) throw result.error;
if (result.status !== 0) {
  console.error("\nbuild: checks failed, refusing to publish public/.");
  process.exit(result.status ?? 1);
}

console.log("\nbuild: checks passed, public/ is ready to publish as-is.");
