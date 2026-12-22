import { defineConfig } from "@playwright/test";

// Contract/service tests do not need Next.js or a database. Keeping this runner
// isolated avoids the dev-server child process that previously stalled teardown.
export default defineConfig({
  testDir: "./tests/regression",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 30_000,
  use: { headless: true },
});
