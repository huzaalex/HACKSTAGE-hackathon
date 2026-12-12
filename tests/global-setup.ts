import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

// fresh throwaway SQLite file per test run (prisma/test.db, never the dev DB)
export default function setup() {
  for (const f of ["prisma/test.db", "prisma/test.db-journal"]) rmSync(f, { force: true });
  execSync("npx prisma db push --skip-generate", { env: { ...process.env, DATABASE_URL: "file:./test.db" }, stdio: "pipe" });
}
