import { getSupabaseServiceConfig } from "../../lib/server/supabase-service-config";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";
import {
  getSupabasePublicConfig,
} from "../../lib/supabase/config";
import {
  assertIsolatedTestDatabaseTarget,
  assertPublicSupabaseKeys,
  assertSafeDatabaseCommand,
  assertSafeDatabaseEnvironment,
  assertSafeSupabaseTarget,
  validateDatabaseEnvironment,
} from "../../lib/shared/database-safety.mjs";
import {
  ISOLATED_TEST_ENV,
  applyIsolatedTestEnv,
  assertSafePlaywrightStorageState,
} from "../support/isolated-test-env.mjs";

const PROD_REF = "iaesusdewcpypenuvnaa";
const DEMO_REF = "smstdqflpsxewklyhfgv";

const PROD_POOLED = `postgresql://postgres.${PROD_REF}:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`;
const PROD_DIRECT = `postgresql://postgres.${PROD_REF}:pass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`;
const DEMO_POOLED = `postgresql://postgres.${DEMO_REF}:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`;
const DEMO_DIRECT = `postgresql://postgres.${DEMO_REF}:pass@aws-0-ap-south-1.pooler.supabase.com:5432/postgres`;
const LOCAL_DB = `postgresql://postgres:postgres@127.0.0.1:5432/simpluxe_test_not_configured`;

const DEMO_ENV = {
  SIMPLUXE_APP_ENV: "development",
  NEXT_PUBLIC_SIMPLUXE_APP_ENV: "development",
  DATABASE_URL: DEMO_POOLED,
  DIRECT_URL: DEMO_DIRECT,
  NEXT_PUBLIC_SUPABASE_URL: `https://${DEMO_REF}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "demo-anon",
  SUPABASE_SERVICE_KEY: "demo-service",
  DEMO_DATABASE_URL: DEMO_POOLED,
  DEMO_DIRECT_URL: DEMO_DIRECT,
  NEXT_PUBLIC_DEMO_SUPABASE_URL: `https://${DEMO_REF}.supabase.co`,
  NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY: "demo-anon",
  DEMO_SUPABASE_SERVICE_KEY: "demo-service",
};

const LOCAL_TEST_ENV = {
  SIMPLUXE_APP_ENV: "test",
  NEXT_PUBLIC_SIMPLUXE_APP_ENV: "test",
  DATABASE_URL: LOCAL_DB,
  DIRECT_URL: LOCAL_DB,
  NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "test-anon",
  SUPABASE_SERVICE_KEY: "test-service",
};

const PROD_ENV = {
  SIMPLUXE_APP_ENV: "production",
  NEXT_PUBLIC_SIMPLUXE_APP_ENV: "production",
  DATABASE_URL: PROD_POOLED,
  DIRECT_URL: PROD_DIRECT,
  NEXT_PUBLIC_SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "prod-anon",
  SUPABASE_SERVICE_KEY: "prod-service",
  DEMO_DATABASE_URL: DEMO_POOLED,
  DEMO_DIRECT_URL: DEMO_DIRECT,
  NEXT_PUBLIC_DEMO_SUPABASE_URL: `https://${DEMO_REF}.supabase.co`,
  NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY: "demo-anon",
  DEMO_SUPABASE_SERVICE_KEY: "demo-service",
};

function withEnv<T>(
  overrides: Record<string, string | undefined>,
  fn: () => T
): T {
  const snapshot: Record<string, string | undefined> = {};
  for (const key of Object.keys(overrides)) {
    snapshot[key] = process.env[key];
    if (overrides[key] === undefined) delete process.env[key];
    else process.env[key] = overrides[key];
  }
  try {
    return fn();
  } finally {
    for (const [key, value] of Object.entries(snapshot)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

test.describe("Database environment safety", () => {
  test("allows consistent verified non-production configuration in development", () => {
    const result = assertSafeDatabaseEnvironment(DEMO_ENV);
    expect(result.appEnv).toBe("development");
    expect(result.primaryRef).toBe(DEMO_REF);
    expect(result.demoRef).toBe(DEMO_REF);
  });

  test("rejects the production project in development", () => {
    expect(() =>
      assertSafeDatabaseEnvironment({
        ...DEMO_ENV,
        DATABASE_URL: PROD_POOLED,
        DIRECT_URL: PROD_DIRECT,
        NEXT_PUBLIC_SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
      })
    ).toThrow(/production|non-production/i);
    expect(() =>
      assertSafeDatabaseEnvironment({
        ...DEMO_ENV,
        DEMO_DATABASE_URL: PROD_POOLED,
        DEMO_DIRECT_URL: PROD_DIRECT,
        NEXT_PUBLIC_DEMO_SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
      })
    ).toThrow(/production|non-production/i);
  });

  test("rejects unknown projects and missing or inconsistent configuration", () => {
    expect(
      validateDatabaseEnvironment({
        ...DEMO_ENV,
        DATABASE_URL: `postgresql://postgres.aaaaaaaaaaaaaaaaaaaa:pass@aws-0-ap-south-1.pooler.supabase.com:6543/postgres`,
      }).issues.length
    ).toBeGreaterThan(0);
    expect(() => assertSafeDatabaseEnvironment({})).toThrow(/safety check failed/i);
    expect(() =>
      assertSafeDatabaseEnvironment({
        ...DEMO_ENV,
        DIRECT_URL: PROD_DIRECT,
      })
    ).toThrow(/same Supabase project/i);
    expect(() =>
      assertSafeDatabaseEnvironment({
        ...DEMO_ENV,
        NEXT_PUBLIC_SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
      })
    ).toThrow(/same Supabase project/i);
    expect(() =>
      assertSafeDatabaseEnvironment({ ...DEMO_ENV, SIMPLUXE_APP_ENV: "unknown" })
    ).toThrow(/Invalid app environment/i);
    expect(() =>
      assertSafeDatabaseEnvironment({
        ...DEMO_ENV,
        SUPABASE_SERVICE_KEY: undefined,
      })
    ).toThrow(/SUPABASE_SERVICE_ROLE_KEY/i);
    expect(() =>
      assertSafeDatabaseEnvironment({
        ...DEMO_ENV,
        DEMO_DATABASE_URL: undefined,
        DEMO_DIRECT_URL: undefined,
        NEXT_PUBLIC_DEMO_SUPABASE_URL: undefined,
        NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY: undefined,
        DEMO_SUPABASE_SERVICE_KEY: undefined,
      })
    ).toThrow(/requires the demo Supabase configuration/i);
    expect(() =>
      assertSafeDatabaseEnvironment({ ...DEMO_ENV, DEMO_DIRECT_URL: undefined })
    ).toThrow(/DEMO_DIRECT_URL is required in development/i);
  });

  test("blocks shared demo and production projects in test mode; allows localhost mock target", () => {
    expect(() =>
      assertSafeDatabaseEnvironment({
        ...DEMO_ENV,
        SIMPLUXE_APP_ENV: "test",
        NEXT_PUBLIC_SIMPLUXE_APP_ENV: "test",
      })
    ).toThrow(/test mode|shared demo/i);
    const local = assertSafeDatabaseEnvironment(LOCAL_TEST_ENV);
    expect(local.appEnv).toBe("test");
    expect(() =>
      assertIsolatedTestDatabaseTarget({
        ...LOCAL_TEST_ENV,
        DATABASE_URL: DEMO_POOLED,
      })
    ).toThrow(/shared demo|disposable/i);
    expect(assertIsolatedTestDatabaseTarget(LOCAL_TEST_ENV).appEnv).toBe("test");
  });

  test("preserves production primary + public demo separation and rejects swapped targets", () => {
    const result = assertSafeDatabaseEnvironment(PROD_ENV);
    expect(result.appEnv).toBe("production");
    expect(result.primaryRef).toBe(PROD_REF);
    expect(result.demoRef).toBe(DEMO_REF);
    expect(() =>
      assertSafeDatabaseEnvironment({
        ...PROD_ENV,
        DEMO_DATABASE_URL: PROD_POOLED,
        DEMO_DIRECT_URL: PROD_DIRECT,
        NEXT_PUBLIC_DEMO_SUPABASE_URL: `https://${PROD_REF}.supabase.co`,
      })
    ).toThrow(/demo mode|non-production/i);
    expect(() =>
      assertSafeDatabaseEnvironment({
        ...PROD_ENV,
        DATABASE_URL: DEMO_POOLED,
        DIRECT_URL: DEMO_DIRECT,
        NEXT_PUBLIC_SUPABASE_URL: `https://${DEMO_REF}.supabase.co`,
      })
    ).toThrow(/primary target|production/i);
  });

  test("Supabase target guard rejects production in development and remote targets in test", () => {
    expect(() =>
      assertSafeSupabaseTarget(
        `https://${PROD_REF}.supabase.co`,
        "prod",
        DEMO_ENV
      )
    ).toThrow(/production|non-production/i);
    expect(
      assertSafeSupabaseTarget(
        `https://${DEMO_REF}.supabase.co`,
        "demo",
        DEMO_ENV
      ).ref
    ).toBe(DEMO_REF);
    expect(() =>
      assertSafeSupabaseTarget(
        `https://${DEMO_REF}.supabase.co`,
        "prod",
        LOCAL_TEST_ENV
      )
    ).toThrow(/shared demo|test mode|localhost/i);
    expect(
      assertSafeSupabaseTarget("http://127.0.0.1:54321", "prod", LOCAL_TEST_ENV)
        .kind
    ).toBe("local");
  });

  test("guards migration, push, reset and seed commands", () => {
    expect(
      assertSafeDatabaseCommand({ command: "migrate status", env: DEMO_ENV }).appEnv
    ).toBe("development");
    expect(() =>
      assertSafeDatabaseCommand({ command: "migrate deploy", env: DEMO_ENV })
    ).toThrow(/ALLOW_SHARED_DEMO_SCHEMA_CHANGE=1/);
    expect(
      assertSafeDatabaseCommand({
        command: "migrate deploy",
        env: { ...DEMO_ENV, ALLOW_SHARED_DEMO_SCHEMA_CHANGE: "1" },
      }).appEnv
    ).toBe("development");
    for (const command of [
      "migrate dev",
      "migrate reset",
      "db push",
      "db pull",
      "db execute",
      "migrate resolve",
    ]) {
      expect(() =>
        assertSafeDatabaseCommand({ command, env: DEMO_ENV })
      ).toThrow(/blocked for the shared demo project/i);
      expect(() =>
        assertSafeDatabaseCommand({
          command,
          env: { ...DEMO_ENV, ALLOW_SHARED_DEMO_SCHEMA_CHANGE: "1" },
        })
      ).toThrow(/blocked for the shared demo project/i);
    }
    for (const args of [[], ["--reset-demo"]]) {
      expect(() => assertSafeDatabaseCommand({
        command: "seed",
        env: { ...DEMO_ENV, ALLOW_SHARED_DEMO_SEED: "1" },
        args,
      })).toThrow(/blocked for the shared demo project/i);
    }
    expect(
      assertSafeDatabaseCommand({ command: "migrate deploy", env: PROD_ENV }).appEnv
    ).toBe("production");
    expect(
      assertSafeDatabaseCommand({ command: "migrate status", env: PROD_ENV }).appEnv
    ).toBe("production");
    for (const command of [
      "migrate reset",
      "migrate dev",
      "db push",
      "db execute",
      "seed",
    ]) {
      expect(() =>
        assertSafeDatabaseCommand({ command, env: PROD_ENV })
      ).toThrow(/production/i);
    }
    expect(
      assertSafeDatabaseCommand({ command: "migrate reset", env: LOCAL_TEST_ENV })
        .appEnv
    ).toBe("test");
    expect(() =>
      assertSafeDatabaseCommand({ command: "db execute", env: LOCAL_TEST_ENV })
    ).not.toThrow();
    expect(() =>
      assertSafeDatabaseCommand({ command: "unknown command", env: LOCAL_TEST_ENV })
    ).toThrow(/Unsupported guarded database command/i);
  });

  test("local development forces demo Supabase configuration and storage keys for all modes", () => {
    withEnv(
      {
        SIMPLUXE_APP_ENV: "development",
        NEXT_PUBLIC_SIMPLUXE_APP_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: `https://${DEMO_REF}.supabase.co`,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "primary-anon",
        SUPABASE_SERVICE_KEY: "primary-service",
        NEXT_PUBLIC_DEMO_SUPABASE_URL: `https://${DEMO_REF}.supabase.co`,
        NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY: "demo-anon",
        DEMO_SUPABASE_SERVICE_KEY: "demo-service",
      },
      () => {
        expect(getSupabasePublicConfig("prod").anonKey).toBe("demo-anon");
        expect(getSupabasePublicConfig("demo").anonKey).toBe("demo-anon");
        expect(getSupabaseServiceConfig("prod").serviceRoleKey).toBe(
          "demo-service"
        );
        expect(getSupabaseServiceConfig("demo").serviceRoleKey).toBe(
          "demo-service"
        );
      }
    );
  });

  test("storage service client selection follows the active target mode in non-development envs", () => {
    withEnv(
      {
        SIMPLUXE_APP_ENV: "test",
        NEXT_PUBLIC_SIMPLUXE_APP_ENV: "test",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "primary-anon",
        SUPABASE_SERVICE_KEY: "primary-service",
        SUPABASE_SERVICE_ROLE_KEY: "primary-service",
        NEXT_PUBLIC_DEMO_SUPABASE_URL: "http://127.0.0.1:54322",
        NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY: "demo-anon",
        DEMO_SUPABASE_SERVICE_KEY: "demo-service",
        DEMO_SUPABASE_SERVICE_ROLE_KEY: "demo-service",
      },
      () => {
        expect(getSupabasePublicConfig("prod").url).toBe(
          "http://127.0.0.1:54321"
        );
        expect(getSupabasePublicConfig("demo").url).toBe(
          "http://127.0.0.1:54322"
        );
        expect(getSupabaseServiceConfig("prod").serviceRoleKey).toBe(
          "primary-service"
        );
        expect(getSupabaseServiceConfig("demo").serviceRoleKey).toBe(
          "demo-service"
        );
      }
    );
  });

  test("isolated test env overrides remote database and Supabase targets", () => {
    const env: Record<string, string | undefined> = {
      SIMPLUXE_APP_ENV: "development",
      DATABASE_URL: DEMO_POOLED,
      NEXT_PUBLIC_SUPABASE_URL: `https://${DEMO_REF}.supabase.co`,
      SUPABASE_SERVICE_KEY: "demo-service",
      NEXT_PUBLIC_DEMO_SUPABASE_URL: `https://${DEMO_REF}.supabase.co`,
    };
    applyIsolatedTestEnv(env);
    expect(env).toMatchObject(ISOLATED_TEST_ENV);
    expect(env.SIMPLUXE_APP_ENV).toBe("test");
    expect(env.DATABASE_URL).toContain("127.0.0.1");
    expect(env.NEXT_PUBLIC_DEMO_SUPABASE_URL).toBe("");
    expect(() => assertSafeDatabaseEnvironment(env)).not.toThrow();
  });

  test("Playwright storage-state guard rejects non-approved Supabase sessions", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "simpluxe-auth-state-"));
    try {
      const prodState = path.join(dir, "prod.json");
      const demoState = path.join(dir, "demo.json");
      fs.writeFileSync(
        prodState,
        JSON.stringify({
          cookies: [
            { name: `sb-${PROD_REF}-auth-token`, value: "redacted" },
          ],
          origins: [],
        })
      );
      fs.writeFileSync(
        demoState,
        JSON.stringify({
          cookies: [
            { name: `sb-${DEMO_REF}-auth-token.0`, value: "redacted" },
          ],
          origins: [],
        })
      );
      expect(() => assertSafePlaywrightStorageState(prodState)).toThrow(/loopback mock sessions/i);
      expect(() => assertSafePlaywrightStorageState(demoState)).toThrow(/loopback mock sessions/i);
      const mockState = path.join(dir, "mock.json");
      fs.writeFileSync(mockState, JSON.stringify({
        cookies: [{ name: "sb-127-auth-token", value: "mock", domain: "localhost" }],
        origins: [],
      }));
      expect(assertSafePlaywrightStorageState(mockState)).toBe(true);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("binds database identities to official hosts and blocks target overrides", () => {
    for (const invalid of [
      DEMO_POOLED.replace("aws-0-ap-south-1.pooler.supabase.com", "database.invalid"),
      DEMO_POOLED + "?host=database.invalid",
    ]) {
      expect(() => assertSafeDatabaseEnvironment({ ...DEMO_ENV, DATABASE_URL: invalid })).toThrow();
    }
    expect(() => assertSafeDatabaseEnvironment({
      ...DEMO_ENV, DIRECT_URL: `postgresql://postgres:pass@db.${DEMO_REF}.supabase.co:5432/postgres`,
    })).not.toThrow();
    expect(() => assertSafeDatabaseEnvironment({ ...PROD_ENV, NODE_ENV: "development" })).toThrow(/development server/);
    expect(() => assertSafeDatabaseEnvironment({ ...DEMO_ENV, CRM_API_BASE_URL: "https://api.invalid" })).toThrow(/localhost/);
    expect(() => assertSafeDatabaseCommand({
      command: "migrate status", args: ["--schema", "alternate.prisma"], env: DEMO_ENV,
    })).toThrow(/Datasource overrides/);
  });

  test("blocks private Supabase keys before public bundling", () => {
    expect(() => assertPublicSupabaseKeys({
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "sb_secret_synthetic",
    })).toThrow(/must contain a public Supabase key/);
    expect(() => assertPublicSupabaseKeys({
      NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY: "synthetic-service-key",
      DEMO_SUPABASE_SERVICE_ROLE_KEY: "synthetic-service-key",
    })).toThrow(/must contain a public Supabase key/);
    expect(() => assertPublicSupabaseKeys(LOCAL_TEST_ENV)).not.toThrow();
  });

  test("demo service configuration fails closed instead of falling back to the primary project", () => {
    withEnv(
      {
        SIMPLUXE_APP_ENV: "test",
        NEXT_PUBLIC_SIMPLUXE_APP_ENV: "test",
        NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "primary-anon",
        SUPABASE_SERVICE_KEY: "primary-service",
        SUPABASE_SERVICE_ROLE_KEY: "primary-service",
        NEXT_PUBLIC_DEMO_SUPABASE_URL: "",
        DEMO_SUPABASE_URL: "",
        NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY: "",
        DEMO_SUPABASE_ANON_KEY: "",
        DEMO_SUPABASE_SERVICE_KEY: "",
        DEMO_SUPABASE_SERVICE_ROLE_KEY: "",
      },
      () => {
        expect(() => getSupabaseServiceConfig("demo")).toThrow(
          /refusing to fall back to the primary project/i
        );
        expect(() => getSupabasePublicConfig("demo")).toThrow(
          /refusing to fall back to the primary project/i
        );
        expect(getSupabaseServiceConfig("prod").serviceRoleKey).toBe(
          "primary-service"
        );
        expect(getSupabasePublicConfig("prod").url).toBe(
          "http://127.0.0.1:54321"
        );
      }
    );
  });
});
