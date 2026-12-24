/**
 * Centralized, fail-closed database environment safety checks.
 *
 * Project refs are public Supabase identifiers (they appear in the browser
 * bundle), never credentials. The allow/deny lists are deliberately checked in
 * instead of read from environment variables so they cannot be bypassed with
 * environment overrides.
 */

export const DATABASE_SAFETY_ERROR_CODE = "DATABASE_SAFETY_BLOCKED";

/** Primary deployed production project. */
export const PRODUCTION_SUPABASE_PROJECT_REFS = Object.freeze([
  "iaesusdewcpypenuvnaa",
]);

/** Approved shared non-production project (local development + public demo). */
export const VERIFIED_NON_PRODUCTION_SUPABASE_PROJECT_REFS = Object.freeze([
  "smstdqflpsxewklyhfgv",
]);

/**
 * Independently isolated automated-test projects. Intentionally empty until a
 * disposable test database exists; tests use localhost-only mock targets.
 */
export const ISOLATED_TEST_SUPABASE_PROJECT_REFS = Object.freeze([]);

export class DatabaseSafetyError extends Error {
  constructor(message, details = []) {
    super(message);
    this.name = "DatabaseSafetyError";
    this.code = DATABASE_SAFETY_ERROR_CODE;
    this.details = details;
  }
}

const APP_ENV_LABELS = new Map([
  ["development", "development"],
  ["dev", "development"],
  ["test", "test"],
  ["testing", "test"],
  ["production", "production"],
  ["prod", "production"],
]);

function readEnv(env, key) {
  const value = env ? env[key] : undefined;
  return typeof value === "string" ? value.trim() : "";
}

function normalizeAppEnv(raw) {
  const key = String(raw || "").trim().toLowerCase();
  if (!key) return "";
  return APP_ENV_LABELS.get(key) || "";
}

export function isProductionRef(ref) {
  return Boolean(ref) && PRODUCTION_SUPABASE_PROJECT_REFS.includes(ref);
}

export function isVerifiedNonProductionRef(ref) {
  return (
    Boolean(ref) && VERIFIED_NON_PRODUCTION_SUPABASE_PROJECT_REFS.includes(ref)
  );
}

export function isIsolatedTestRef(ref) {
  return Boolean(ref) && ISOLATED_TEST_SUPABASE_PROJECT_REFS.includes(ref);
}

export function maskProjectRef(ref) {
  if (!ref) return "none";
  const value = String(ref);
  if (value.length <= 8) return "***";
  return `${value.slice(0, 4)}…${value.slice(-4)}`;
}

/**
 * Resolve the explicit application environment. Never relies solely on
 * NODE_ENV: SIMPLUXE_APP_ENV (or its public mirror) wins, then Vercel's
 * environment, then NODE_ENV. Unknown values fail closed.
 */
export function resolveAppEnv(env = process.env) {
  const serverLabel = readEnv(env, "SIMPLUXE_APP_ENV");
  const publicLabel = readEnv(env, "NEXT_PUBLIC_SIMPLUXE_APP_ENV");
  const nodeEnv = readEnv(env, "NODE_ENV").toLowerCase();
  const explicit = serverLabel || publicLabel;
  if (explicit) {
    const normalized = normalizeAppEnv(explicit);
    if (!normalized || (publicLabel && !normalizeAppEnv(publicLabel))) {
      throw new DatabaseSafetyError(
        "Invalid app environment label. Use development, test, or production."
      );
    }
    if (serverLabel && publicLabel && normalized !== normalizeAppEnv(publicLabel)) {
      throw new DatabaseSafetyError("SIMPLUXE_APP_ENV and NEXT_PUBLIC_SIMPLUXE_APP_ENV must agree.");
    }
    if (nodeEnv === "development" && normalized === "production") {
      throw new DatabaseSafetyError("A Next.js development server cannot use production mode.");
    }
    return normalized;
  }

  const vercelEnv = readEnv(env, "VERCEL_ENV").toLowerCase();
  if (vercelEnv === "production" && nodeEnv !== "development") return "production";
  if (vercelEnv === "preview" || vercelEnv === "development") {
    return "development";
  }

  if (nodeEnv === "production") return "production";
  if (nodeEnv === "test") return "test";
  if (nodeEnv === "development") return "development";

  return "unknown";
}

function isLocalHost(host) {
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "[::1]"
  );
}

function parseSupabaseProjectRef(ref) {
  return /^[a-z0-9]{20}$/.test(ref) ? ref : null;
}

/**
 * Parse a PostgreSQL connection URL without ever returning credentials.
 */
export function parseDatabaseTarget(url) {
  const raw = String(url || "").trim();
  if (!raw) return { kind: "missing", ref: null };

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { kind: "invalid", ref: null };
  }

  if (parsed.protocol !== "postgres:" && parsed.protocol !== "postgresql:") {
    return { kind: "invalid", ref: null };
  }
  if ([...parsed.searchParams.keys()].some((key) =>
    /^(host|hostaddr|port|user|username|password|dbname|database|service)$/i.test(key)
  )) return { kind: "invalid", ref: null };

  const host = parsed.hostname.toLowerCase();
  // The database hostname, or the tenant-qualified user on an official
  // Supavisor endpoint, determines the project. Usernames on other hosts do not.
  const directRef = host.match(/^db\.([a-z0-9]{20})\.supabase\.co$/)?.[1];
  if (directRef) return { kind: "supabase", ref: directRef };
  if (isLocalHost(host)) return { kind: "local", ref: null };

  let username = "";
  try {
    username = decodeURIComponent(parsed.username || "").toLowerCase();
  } catch {
    username = "";
  }

  if (/^[a-z0-9-]+\.pooler\.supabase\.com$/.test(host)) {
    const ref = parseSupabaseProjectRef(username.slice(username.lastIndexOf(".") + 1));
    if (ref) return { kind: "supabase", ref };
  }

  return { kind: "unknown-remote", ref: null };
}

/**
 * Parse a Supabase project URL without returning any credentials.
 */
export function parseSupabaseTarget(url) {
  const raw = String(url || "").trim();
  if (!raw) return { kind: "missing", ref: null };

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { kind: "invalid", ref: null };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { kind: "invalid", ref: null };
  }

  const host = parsed.hostname.toLowerCase();
  if (host.endsWith(".supabase.co") && parsed.protocol === "https:" &&
      !parsed.port && !parsed.username && !parsed.password &&
      parsed.pathname === "/" && !parsed.search && !parsed.hash) {
    const ref = parseSupabaseProjectRef(
      host.slice(0, -".supabase.co".length)
    );
    return ref
      ? { kind: "supabase", ref }
      : { kind: "unknown-remote", ref: null };
  }

  if (isLocalHost(host)) return { kind: "local", ref: null };
  return { kind: "unknown-remote", ref: null };
}

function sameTarget(a, b) {
  return a.kind === b.kind && (a.kind === "local" || a.ref === b.ref);
}

function describeTarget(target) {
  if (!target) return "missing";
  if (target.kind === "supabase") {
    return `supabase:${maskProjectRef(target.ref)}`;
  }
  if (target.kind === "local") return "local";
  return target.kind;
}

function assertValidTarget(target, label, issues) {
  if (target.kind === "missing") {
    issues.push(`${label} is required.`);
    return false;
  }
  if (target.kind === "invalid") {
    issues.push(`${label} is not a valid URL.`);
    return false;
  }
  return true;
}

function pushTargetPolicyIssues(target, appEnv, label, issues, mode = "primary") {
  if (!target || (target.kind !== "supabase" && target.kind !== "local")) {
    issues.push(`${label} must resolve to a recognized Supabase project or local test database.`);
    return;
  }

  if (target.kind === "supabase" && isProductionRef(target.ref)) {
    if (appEnv !== "production" || mode === "demo") {
      issues.push(
        `${label} points to the production project (${maskProjectRef(target.ref)}), which is forbidden in ${appEnv === "production" ? "demo mode" : `${appEnv} mode`}.`
      );
      return;
    }
  }

  if (appEnv === "development") {
    if (target.kind !== "supabase" || !isVerifiedNonProductionRef(target.ref)) {
      issues.push(
        `${label} must use a verified non-production Supabase project in development.`
      );
    }
    return;
  }

  if (appEnv === "test") {
    if (target.kind === "local") return;
    if (target.kind === "supabase" && isIsolatedTestRef(target.ref)) return;
    issues.push(
      `${label} must be a localhost or independently isolated test database in test mode; shared demo and production projects are forbidden.`
    );
    return;
  }

  if (appEnv === "production") {
    if (mode === "demo") {
      if (target.kind !== "supabase" || !isVerifiedNonProductionRef(target.ref)) {
        issues.push(
          `${label} must use the verified non-production project for demo mode in production.`
        );
      }
    } else if (target.kind !== "supabase" || !isProductionRef(target.ref)) {
      issues.push(
        `${label} must use the production Supabase project for the primary target in production.`
      );
    }
  }
}

/**
 * Validate all database, Supabase Auth, and storage targets together.
 * Returns a safe summary (masked refs only) or throws DatabaseSafetyError.
 */
export function validateDatabaseEnvironment(env = process.env) {
  const issues = [];
  let appEnv = "unknown";

  try {
    appEnv = resolveAppEnv(env);
  } catch (error) {
    issues.push(error instanceof Error ? error.message : String(error));
  }

  if (appEnv === "development" || appEnv === "test") {
    for (const key of ["NEXT_PUBLIC_API_URL", "CRM_API_BASE_URL"]) {
      const value = readEnv(env, key);
      if (!value || value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) continue;
      if (parseSupabaseTarget(value).kind !== "local") {
        issues.push(`${key} must target a localhost service in ${appEnv} mode.`);
      }
    }
  }

  if (appEnv === "unknown") {
    issues.push(
      "Set SIMPLUXE_APP_ENV explicitly to development, test, or production."
    );
  }

  const primaryDb = parseDatabaseTarget(env.DATABASE_URL);
  const directDb = parseDatabaseTarget(env.DIRECT_URL);
  const publicSupabase = parseSupabaseTarget(env.NEXT_PUBLIC_SUPABASE_URL);
  const aliasSupabase = parseSupabaseTarget(env.SUPABASE_URL);

  const primaryDbValid = assertValidTarget(primaryDb, "DATABASE_URL", issues);
  const directDbValid = assertValidTarget(directDb, "DIRECT_URL", issues);
  const publicSupabaseValid = assertValidTarget(
    publicSupabase,
    "NEXT_PUBLIC_SUPABASE_URL",
    issues
  );
  if (readEnv(env, "SUPABASE_URL")) {
    assertValidTarget(aliasSupabase, "SUPABASE_URL", issues);
  }

  const primaryAnonKey =
    readEnv(env, "NEXT_PUBLIC_SUPABASE_ANON_KEY") ||
    readEnv(env, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  const primaryServiceKey =
    readEnv(env, "SUPABASE_SERVICE_ROLE_KEY") ||
    readEnv(env, "SUPABASE_SERVICE_KEY");
  if (!primaryAnonKey) {
    issues.push(
      "NEXT_PUBLIC_SUPABASE_ANON_KEY or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required for browser authentication."
    );
  }
  if (!primaryServiceKey) {
    issues.push(
      "SUPABASE_SERVICE_ROLE_KEY (or SUPABASE_SERVICE_KEY) is required."
    );
  }

  if (primaryDbValid && directDbValid && !sameTarget(primaryDb, directDb)) {
    issues.push(
      "DATABASE_URL and DIRECT_URL must point to the same Supabase project."
    );
  }
  if (primaryDbValid && sameTarget(primaryDb, directDb)) {
    pushTargetPolicyIssues(primaryDb, appEnv, "DATABASE_URL", issues);
  }
  if (publicSupabaseValid && primaryDbValid) {
    if (!sameTarget(publicSupabase, primaryDb)) {
      issues.push(
        "NEXT_PUBLIC_SUPABASE_URL and DATABASE_URL must belong to the same Supabase project."
      );
    }
  }
  if (publicSupabaseValid) {
    pushTargetPolicyIssues(
      publicSupabase,
      appEnv,
      "NEXT_PUBLIC_SUPABASE_URL",
      issues
    );
  }
  if (readEnv(env, "SUPABASE_URL") && publicSupabaseValid) {
    if (aliasSupabase.kind === "local" && publicSupabase.kind === "local") {
      // Both localhost aliases are acceptable in test mode.
    } else if (!sameTarget(aliasSupabase, publicSupabase)) {
      issues.push(
        "SUPABASE_URL and NEXT_PUBLIC_SUPABASE_URL must point to the same Supabase project."
      );
    }
    pushTargetPolicyIssues(aliasSupabase, appEnv, "SUPABASE_URL", issues);
  }

  const demoDbRaw = readEnv(env, "DEMO_DATABASE_URL");
  const demoDirectRaw = readEnv(env, "DEMO_DIRECT_URL");
  const demoPublicUrlRaw =
    readEnv(env, "NEXT_PUBLIC_DEMO_SUPABASE_URL") ||
    readEnv(env, "DEMO_SUPABASE_URL");
  const demoAnonKey =
    readEnv(env, "NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY") ||
    readEnv(env, "DEMO_SUPABASE_ANON_KEY");
  const demoServiceKey =
    readEnv(env, "DEMO_SUPABASE_SERVICE_ROLE_KEY") ||
    readEnv(env, "DEMO_SUPABASE_SERVICE_KEY");
  const demoAny = Boolean(
    demoDbRaw ||
      demoDirectRaw ||
      demoPublicUrlRaw ||
      demoAnonKey ||
      demoServiceKey ||
      readEnv(env, "NEXT_PUBLIC_DEMO_SUPABASE_URL")
  );

  let demoDb = null;
  let demoPublic = null;
  let demoDirect = null;
  if (demoAny) {
    demoDb = parseDatabaseTarget(demoDbRaw);
    demoPublic = parseSupabaseTarget(demoPublicUrlRaw);
    demoDirect = demoDirectRaw ? parseDatabaseTarget(demoDirectRaw) : null;

    const demoDbValid = assertValidTarget(demoDb, "DEMO_DATABASE_URL", issues);
    const demoPublicValid = assertValidTarget(
      demoPublic,
      "NEXT_PUBLIC_DEMO_SUPABASE_URL",
      issues
    );
    if (!readEnv(env, "NEXT_PUBLIC_DEMO_SUPABASE_URL") || !readEnv(env, "NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY")) {
      issues.push("Public demo authentication requires NEXT_PUBLIC_DEMO_SUPABASE_URL and NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY.");
    }
    if (demoDirectRaw) {
      const demoDirectValid = assertValidTarget(
        demoDirect,
        "DEMO_DIRECT_URL",
        issues
      );
      if (demoDbValid && demoDirectValid && !sameTarget(demoDb, demoDirect)) {
        issues.push(
          "DEMO_DATABASE_URL and DEMO_DIRECT_URL must point to the same Supabase project."
        );
      }
    }
    if (demoDbValid && demoPublicValid && !sameTarget(demoDb, demoPublic)) {
      issues.push(
        "NEXT_PUBLIC_DEMO_SUPABASE_URL and DEMO_DATABASE_URL must belong to the same Supabase project."
      );
    }
    if (!demoAnonKey) {
      issues.push(
        "NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY is required when demo database variables are configured."
      );
    }
    if (!demoServiceKey) {
      issues.push(
        "DEMO_SUPABASE_SERVICE_KEY (or DEMO_SUPABASE_SERVICE_ROLE_KEY) is required when demo database variables are configured."
      );
    }
    if (demoDbValid) {
      pushTargetPolicyIssues(demoDb, appEnv, "DEMO_DATABASE_URL", issues, "demo");
    }
    if (demoPublicValid) {
      pushTargetPolicyIssues(
        demoPublic,
        appEnv,
        "NEXT_PUBLIC_DEMO_SUPABASE_URL",
        issues,
        "demo"
      );
    }
    if (
      appEnv === "development" &&
      demoDbValid &&
      primaryDbValid &&
      demoDb.kind === "supabase" &&
      primaryDb.kind === "supabase" &&
      demoDb.ref !== primaryDb.ref
    ) {
      issues.push(
        "Local development must use the same verified non-production project for both primary and demo targets."
      );
    }
  }

  if (appEnv === "development") {
    if (!demoAny) {
      issues.push(
        "Local development requires the demo Supabase configuration (DEMO_DATABASE_URL, DEMO_DIRECT_URL, NEXT_PUBLIC_DEMO_SUPABASE_URL, NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY, DEMO_SUPABASE_SERVICE_KEY)."
      );
    } else if (!demoDirect) {
      issues.push("DEMO_DIRECT_URL is required in development.");
    }
  }

  const summary = {
    appEnv,
    primary: describeTarget(primaryDb),
    direct: describeTarget(directDb),
    supabase: describeTarget(publicSupabase),
    demo: demoAny ? describeTarget(demoDb) : null,
    demoSupabase: demoAny ? describeTarget(demoPublic) : null,
    primaryRef: primaryDb?.kind === "supabase" ? primaryDb.ref : null,
    demoRef: demoDb?.kind === "supabase" ? demoDb.ref : null,
    issues,
  };

  return summary;
}

export function assertSafeDatabaseEnvironment(env = process.env) {
  const result = validateDatabaseEnvironment(env);
  if (result.issues.length > 0) {
    throw new DatabaseSafetyError(
      `Database environment safety check failed:\n- ${result.issues.join("\n- ")}`,
      result.issues
    );
  }
  return result;
}

export function assertPublicSupabaseKeys(env = process.env) {
  const privilegedKeys = [
    "SUPABASE_SERVICE_ROLE_KEY", "SUPABASE_SERVICE_KEY",
    "DEMO_SUPABASE_SERVICE_ROLE_KEY", "DEMO_SUPABASE_SERVICE_KEY",
  ].map((key) => readEnv(env, key)).filter(Boolean);
  for (const name of [
    "NEXT_PUBLIC_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "NEXT_PUBLIC_DEMO_SUPABASE_ANON_KEY",
  ]) {
    const key = readEnv(env, name);
    const jwt = key.split(".");
    let role;
    if (jwt.length === 3) {
      try {
        role = JSON.parse(atob(jwt[1].replace(/-/g, "+").replace(/_/g, "/"))).role;
      } catch {
        // Opaque publishable keys have no JWT claims.
      }
    }
    if (key.startsWith("sb_secret_") || privilegedKeys.includes(key) || role === "service_role") {
      throw new DatabaseSafetyError(`${name} must contain a public Supabase key.`);
    }
  }
}

/**
 * Defense-in-depth check used wherever a Supabase URL is selected
 * (public/auth config, storage, service clients).
 */
export function assertSafeSupabaseTarget(url, mode = "prod", env = process.env) {
  const issues = [];
  let appEnv = "unknown";
  try {
    appEnv = resolveAppEnv(env);
  } catch (error) {
    issues.push(error instanceof Error ? error.message : String(error));
  }
  if (appEnv === "unknown") {
    issues.push(
      "Set SIMPLUXE_APP_ENV explicitly to development, test, or production."
    );
  }

  const target = parseSupabaseTarget(url);
  if (target.kind === "missing") issues.push("Supabase URL is missing.");
  else if (target.kind === "invalid") issues.push("Supabase URL is invalid.");
  else pushTargetPolicyIssues(target, appEnv, "Supabase URL", issues, mode);

  if (issues.length > 0) {
    throw new DatabaseSafetyError(
      `Supabase target safety check failed:\n- ${issues.join("\n- ")}`,
      issues
    );
  }
  return target;
}

/**
 * Guard for live database-backed tests and test configs. Requires an explicit
 * test environment and a localhost or independently isolated test database.
 */
export function assertIsolatedTestDatabaseTarget(env = process.env) {
  const issues = [];
  let appEnv = "unknown";
  try {
    appEnv = resolveAppEnv(env);
  } catch (error) {
    issues.push(error instanceof Error ? error.message : String(error));
  }
  if (appEnv !== "test") {
    issues.push(
      "Live database-backed tests must set SIMPLUXE_APP_ENV=test explicitly."
    );
  }

  const db = parseDatabaseTarget(env.DATABASE_URL);
  if (db.kind === "missing") {
    issues.push("DATABASE_URL must be supplied explicitly for live tests.");
  } else if (
    db.kind !== "local" &&
    !(db.kind === "supabase" && isIsolatedTestRef(db.ref))
  ) {
    issues.push(
      "Live database-backed tests require a disposable localhost or independently isolated test database; shared demo and production projects are blocked."
    );
  }

  if (readEnv(env, "DIRECT_URL")) {
    const direct = parseDatabaseTarget(env.DIRECT_URL);
    if (
      direct.kind !== "local" &&
      !(direct.kind === "supabase" && isIsolatedTestRef(direct.ref))
    ) {
      issues.push(
        "DIRECT_URL must also target the disposable localhost or isolated test database."
      );
    }
  }

  if (issues.length > 0) {
    throw new DatabaseSafetyError(
      `Test database safety check failed:\n- ${issues.join("\n- ")}`,
      issues
    );
  }
  return { appEnv, target: describeTarget(db) };
}

const READ_ONLY_COMMANDS = new Set([
  "migrate status",
  "validate",
  "generate",
  "format",
]);

const SHARED_DEMO_FORBIDDEN_DESTRUCTIVE_COMMANDS = new Set([
  "migrate reset",
  "migrate dev",
  "db push",
  "db pull",
  "db execute",
  "migrate resolve",
]);

/**
 * Guard for Prisma/seed/test commands after validating the full environment.
 * Shared demo project writes require explicit one-shot confirmation flags;
 * destructive/reset commands are always blocked against the shared demo or
 * production targets.
 */
export function assertSafeDatabaseCommand({
  command,
  env = process.env,
  args = [],
}) {
  const result = assertSafeDatabaseEnvironment(env);
  const normalized = String(command || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
  if (args.some((arg) => /^--(?:schema|config|url|shadow-database-url|from-url|to-url)(?:=|$)/.test(arg))) {
    throw new DatabaseSafetyError("Datasource overrides are blocked for guarded database commands.");
  }
  if (normalized === "db seed") {
    return assertSafeDatabaseCommand({ command: "seed", env, args });
  }

  if (READ_ONLY_COMMANDS.has(normalized)) {
    return result;
  }

  const sharedDemo =
    result.primaryRef !== null && isVerifiedNonProductionRef(result.primaryRef);

  if (result.appEnv === "production" && normalized !== "migrate deploy") {
    throw new DatabaseSafetyError(
      `Command "${normalized}" is blocked in production. Only read-only commands and "migrate deploy" are allowed.`
    );
  }

  if (normalized === "migrate deploy") {
    if (
      sharedDemo &&
      readEnv(env, "ALLOW_SHARED_DEMO_SCHEMA_CHANGE") !== "1"
    ) {
      throw new DatabaseSafetyError(
        "Applying migrations to the shared demo project requires ALLOW_SHARED_DEMO_SCHEMA_CHANGE=1 after review and explicit approval."
      );
    }
    return result;
  }

  if (normalized === "seed") {
    if (result.appEnv === "production") {
      throw new DatabaseSafetyError("Demo seed commands are blocked in production.");
    }
    if (sharedDemo) throw new DatabaseSafetyError(
      "Seed scripts can overwrite records or modify Auth accounts and are blocked for the shared demo project."
    );
    return result;
  }

  if (SHARED_DEMO_FORBIDDEN_DESTRUCTIVE_COMMANDS.has(normalized)) {
    if (result.appEnv === "production") {
      throw new DatabaseSafetyError(
        `Destructive/local schema command "${normalized}" is blocked in production.`
      );
    }
    if (sharedDemo) {
      throw new DatabaseSafetyError(
        `Command "${normalized}" is blocked for the shared demo project. Use a disposable isolated test database instead.`
      );
    }
    if (result.appEnv !== "test") {
      throw new DatabaseSafetyError(
        `Command "${normalized}" is only allowed against an explicit test environment and a disposable isolated test database.`
      );
    }
    return result;
  }

  if (normalized === "test") {
    if (sharedDemo) {
      throw new DatabaseSafetyError(
        "Database-backed tests cannot run against the shared demo project."
      );
    }
    return result;
  }

  throw new DatabaseSafetyError(
    `Unsupported guarded database command "${normalized}".`
  );
}

export function formatDatabaseSafetySummary(result) {
  const parts = [
    `env=${result.appEnv}`,
    `primary=${result.primary}`,
    `supabase=${result.supabase}`,
  ];
  if (result.demo) parts.push(`demo=${result.demo}`);
  if (result.demoSupabase) parts.push(`demoSupabase=${result.demoSupabase}`);
  return parts.join(" ");
}
