import { defineConfig } from "@playwright/test";

if (process.env.RUN_PHASE4B2_PG !== "1") {
  throw new Error("Live PostgreSQL tests require RUN_PHASE4B2_PG=1. See the manual PowerShell command in the Phase 4B.2 test instructions.");
}
if (!process.env.DATABASE_URL) {
  throw new Error("Live PostgreSQL tests require DATABASE_URL. Load it from .env.local with node --env-file=.env.local.");
}

export default defineConfig({
  testDir: "./tests/postgres",
  testMatch: "**/phase4b2-live.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 60_000,
  use: { headless: true },
});
