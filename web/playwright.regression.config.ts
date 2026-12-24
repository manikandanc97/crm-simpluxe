import { defineConfig } from "@playwright/test";
import { ISOLATED_TEST_ENV, applyIsolatedTestEnv } from "./tests/support/isolated-test-env.mjs";

applyIsolatedTestEnv(process.env);

const baseURL = "http://localhost:3100";

export default defineConfig({
  testDir: "./tests/regression",
  fullyParallel: false,
  workers: 1,
  reporter: "list",
  timeout: 30_000,
  use: { baseURL, headless: true },
  webServer: {
    command: "node node_modules/next/dist/bin/next build && node node_modules/next/dist/bin/next start -p 3100",
    url: `${baseURL}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      ...ISOLATED_TEST_ENV,
      NEXT_PUBLIC_SITE_URL: baseURL,
      NEXT_PUBLIC_APP_URL: baseURL,
      GOOGLE_API_KEY: "",
      GEMINI_API_KEY: "",
      GOOGLE_GENERATIVE_AI_API_KEY: "",
    },
  },
});
