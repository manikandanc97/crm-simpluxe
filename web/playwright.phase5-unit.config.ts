import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/regression",
  testMatch: ["phase5-financial-integration.spec.ts", "projects-phase4b2-payments.spec.ts"],
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 30_000,
  use: { headless: true },
});
