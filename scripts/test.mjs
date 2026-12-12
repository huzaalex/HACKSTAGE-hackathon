// Vitest loads itself twice when the cwd has a lowercase drive letter (VS Code terminal on Windows).
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";

const cwd = realpathSync.native(process.cwd());
const r = spawnSync(process.execPath, [`${cwd}/node_modules/vitest/vitest.mjs`, "run", ...process.argv.slice(2)], { cwd, stdio: "inherit" });
process.exit(r.status ?? 1);
