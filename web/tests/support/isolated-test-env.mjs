import fs from "node:fs";
import {
  DatabaseSafetyError,
} from "../../lib/shared/database-safety.mjs";

const BLOCKED_LOCAL_DB_URL =
  "postgresql://postgres:postgres@127.0.0.1:5432/simpluxe_test_not_configured";

/**
 * Safe, local-only environment for mock-based automated tests.
 * Explicitly overrides every remote DB/Supabase variable so .env.local cannot
 * leak the shared demo or production project into test processes/servers.
 */
export const ISOLATED_TEST_ENV = Object.freeze({
  SIMPLUXE_APP_ENV: "test",
  NEXT_PUBLIC_SIMPLUXE_APP_ENV: "test",
  NEXT_PUBLIC_API_URL: "http://127.0.0.1:3999/api",
  CRM_API_BASE_URL: "http://127.0.0.1:3999/api",
  DATABASE_URL: BLOCKED_LOCAL_DB_URL,
  DIRECT_URL: BLOCKED_LOCAL_DB_URL,
  DEMO_DATABASE_URL: "",
  DEMO_DIRECT_URL: "",
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "isolated-test-anon-key",
  SUPABASE_ANON_KEY: "isolated-test-anon-key",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "isolated-test-anon-key",
  SUPABASE_SERVICE_KEY: "isolated-test-service-key",
  SUPABASE_SERVICE_ROLE_KEY: "isolated-test-service-key",
  NEXT_PUBLIC_DEMO_SUPABASE_URL: "",
  DEMO_SUPABASE_URL: "",
  NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY: "",
  DEMO_SUPABASE_ANON_KEY: "",
  DEMO_SUPABASE_SERVICE_KEY: "",
  DEMO_SUPABASE_SERVICE_ROLE_KEY: "",
  FIELD_ENCRYPTION_KEY: "10".repeat(32),
  UPSTASH_REDIS_REST_URL: "",
  UPSTASH_REDIS_REST_TOKEN: "",
  RUN_LIVE_DB_TESTS: "0",
  RUN_PHASE4B2_PG: "0",
});

export function applyIsolatedTestEnv(env = process.env) {
  for (const [key, value] of Object.entries(ISOLATED_TEST_ENV)) {
    env[key] = value;
  }
  return env;
}

const SUPABASE_AUTH_COOKIE_PATTERN = /^sb-(.+?)-auth-token(?:\.\d+)?$/;

/**
 * Accept only loopback state for the mock Supabase endpoint.
 */
export function assertSafePlaywrightStorageState(statePath) {
  if (!fs.existsSync(statePath)) return false;
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(statePath, "utf8"));
  } catch {
    throw new DatabaseSafetyError(
      "Playwright auth storage state is not valid JSON; refusing to use it."
    );
  }
  const cookies = Array.isArray(parsed?.cookies) ? parsed.cookies : [];
  const loopback = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);
  for (const state of parsed?.origins ?? []) {
    if (!URL.canParse(state.origin) || !loopback.has(new URL(state.origin).hostname)) {
      throw new DatabaseSafetyError("Playwright mock state contains a non-loopback origin.");
    }
  }
  for (const cookie of cookies) {
    const name = typeof cookie?.name === "string" ? cookie.name : "";
    const match = name.match(SUPABASE_AUTH_COOKIE_PATTERN);
    if (!loopback.has(cookie.domain) || (match && match[1] !== "127")) {
      throw new DatabaseSafetyError(
        "Playwright auth storage state must use loopback mock sessions."
      );
    }
  }
  return true;
}

export function resolvePlaywrightStorageState(env = process.env) {
  const explicitPath = (env.PLAYWRIGHT_AUTH_STATE || "").trim();
  if (!explicitPath) {
    return { cookies: [], origins: [] };
  }
  assertSafePlaywrightStorageState(explicitPath);
  return JSON.parse(fs.readFileSync(explicitPath, "utf8"));
}
