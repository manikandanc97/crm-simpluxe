import { defineConfig } from "@playwright/test";
import { assertIsolatedTestDatabaseTarget } from "./lib/shared/database-safety.mjs";

if (process.env.RUN_PHASE4B2_PG !== "1") {
  throw new Error(
    "Live PostgreSQL tests require RUN_PHASE4B2_PG=1 and an explicitly supplied disposable localhost PostgreSQL target."
  );
}
assertIsolatedTestDatabaseTarget(process.env);

export default defineConfig({
  testDir: "./tests/postgres",
  testMatch: "**/phase4b2-live.spec.ts",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 60_000,
  use: { headless: true },
});
