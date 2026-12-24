import { defineConfig, devices } from '@playwright/test';
import {
  ISOLATED_TEST_ENV,
  applyIsolatedTestEnv,
  resolvePlaywrightStorageState,
} from './tests/support/isolated-test-env.mjs';

applyIsolatedTestEnv(process.env);

const isIsolatedRun = process.env.PLAYWRIGHT_ISOLATED === '1';
const testPort = isIsolatedRun ? 3100 : 3000;
const testBaseUrl = `http://localhost:${testPort}`;
const authStorageState = resolvePlaywrightStorageState(process.env);

export default defineConfig({
  testDir: './tests',

  /* Run tests sequentially to avoid Supabase concurrent session and rate limit conflicts */
  fullyParallel: false,

  /* Fail if test.only is committed */
  forbidOnly: !!process.env.CI,

  /* Retry only in CI */
  retries: process.env.CI ? 2 : 0,

  /* One worker for deterministic session stability */
  workers: 1,

  /* Deterministic console status plus an artifact that never auto-opens. */
  reporter: [
    ['line'],
    ['html', { open: 'never' }],
  ],

  /* Shared settings */
  use: {
    /* Your local Next.js app */
    baseURL: testBaseUrl,

    /* Capture screenshot only on test failure */
    screenshot: 'only-on-failure',

    /* Record video only for failed tests */
    video: 'retain-on-failure',

    /* Save trace on first retry */
    trace: 'on-first-retry',

    /* Ignore HTTPS certificate errors (useful in local dev) */
    ignoreHTTPSErrors: true,

    /* Viewport */
    viewport: {
      width: 1440,
      height: 900,
    },

    /* Headless browser */
    headless: true,
  },

  /* Browser Projects */
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        storageState: isIsolatedRun
          ? { cookies: [], origins: [] }
          : authStorageState,
      },
    },
  ],

  /* Automatically start Next.js before tests */
  webServer: {
    command: isIsolatedRun
      ? `node node_modules/next/dist/bin/next build && node node_modules/next/dist/bin/next start -p ${testPort}`
      : `node node_modules/next/dist/bin/next dev -p ${testPort}`,
    url: testBaseUrl,
    reuseExistingServer: false,
    timeout: 120 * 1000,
    env: {
      ...ISOLATED_TEST_ENV,
      NEXT_PUBLIC_SITE_URL: testBaseUrl,
      NEXT_PUBLIC_APP_URL: testBaseUrl,
      GOOGLE_API_KEY: '',
      GEMINI_API_KEY: '',
      GOOGLE_GENERATIVE_AI_API_KEY: '',
    },
  },
});
