import { Prisma } from "@prisma/client";
import { getDbMode } from "@/lib/server/db-context";
import { getSupabaseServiceConfig } from "@/lib/server/supabase-service-config";
import {
  getConfiguredDemoIdentity,
  getConfiguredOwnerEmail,
  isDemoAccountIdentity,
  normalizeEmail,
} from "@/lib/server/auth/owner";
import prisma from "@/lib/server/prisma";

export const DEMO_CONFIG_KEY = "default";
export const DEMO_TENANT_SLUG = "simpluxe-demo";

export type DemoAuditAction =
  | "DEMO_PROVISIONED"
  | "USERNAME_UPDATED"
  | "PASSWORD_UPDATED"
  | "STATUS_ENABLED"
  | "STATUS_DISABLED"
  | "SESSIONS_REVOKED"
  | "DATA_RESET_COMPLETED"
  | "DATA_RESET_FAILED";

export interface DemoConfigRecord {
  id: string;
  key: string;
  userId: string;
  tenantId: string;
  username: string;
  isEnabled: boolean;
  sessionInvalidatedAt: Date | null;
  lastPasswordChangedAt: Date | null;
  lastResetAt: Date | null;
  resetInProgress: boolean;
  updatedByUserId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type DemoConfigLookupResult =
  | { status: "found"; config: DemoConfigRecord }
  | { status: "missing" }
  | { status: "migration_required" };

/**
 * Detects whether a Prisma error indicates that the additive Phase 5 tables
 * have not yet been migrated in the connected database.
 */
export function isMissingDemoTableError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    if (error.code === "P2021" || error.code === "P2022") {
      return true;
    }
  }
  const message =
    error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    message.includes("demoaccountconfig") &&
    (message.includes("does not exist") || message.includes("no such table"))
  );
}

/**
 * Reads the persisted DemoAccountConfig directly from PostgreSQL without
 * caching so enable/disable, username edits, and session revocations take
 * effect immediately across requests and server instances.
 */
export async function getDemoAccountConfig(): Promise<DemoConfigLookupResult> {
  const hasDbUrl =
    getDbMode() === "demo"
      ? Boolean(process.env.DEMO_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim())
      : Boolean(process.env.DATABASE_URL?.trim());
  if (!hasDbUrl) {
    return { status: "missing" };
  }
  try {
    const config = await prisma.demoAccountConfig.findUnique({
      where: { key: DEMO_CONFIG_KEY },
    });
    if (!config) {
      return { status: "missing" };
    }
    return { status: "found", config };
  } catch (error) {
    if (isMissingDemoTableError(error)) {
      return { status: "migration_required" };
    }
    throw error;
  }
}

/**
 * Ensures the singleton DemoAccountConfig row exists once the migration is applied,
 * bootstrapping only from stable identity references in environment variables.
 * Never overwrites editable fields (username, isEnabled) on an existing row.
 */
export async function ensureDemoAccountConfig(params: {
  userId: string;
  tenantId: string;
  actorUserId?: string;
}): Promise<DemoConfigRecord> {
  const existing = await prisma.demoAccountConfig.findUnique({
    where: { key: DEMO_CONFIG_KEY },
  });
  if (existing) {
    return existing;
  }

  const demoEnv = getConfiguredDemoIdentity();
  const bootstrapUsername = normalizeEmail(
    demoEnv.email || demoEnv.username || "demo@domain.in"
  );

  return prisma.demoAccountConfig.create({
    data: {
      key: DEMO_CONFIG_KEY,
      userId: params.userId,
      tenantId: params.tenantId,
      username: bootstrapUsername,
      isEnabled: true,
      updatedByUserId: params.actorUserId ?? null,
    },
  });
}

/**
 * Pure helper to determine whether a JWT issued-at timestamp (`iat`, seconds)
 * is invalidated by `sessionInvalidatedAt`.
 */
export function isTokenIssuedBeforeInvalidation(
  tokenIatSeconds: number | undefined,
  sessionInvalidatedAt: Date | null | undefined
): boolean {
  if (!sessionInvalidatedAt) {
    return false;
  }
  if (typeof tokenIatSeconds !== "number" || !Number.isFinite(tokenIatSeconds)) {
    // Fail closed when revocation timestamp exists but token lacks verifiable iat
    return true;
  }
  return tokenIatSeconds * 1000 < sessionInvalidatedAt.getTime();
}

/**
 * Enforces persisted demo account status and session revocation timestamp on
 * protected API requests. Fails closed if account is disabled or token was
 * issued prior to the latest revocation / password change / disable event.
 */
export async function checkDemoAccessAllowed(params: {
  userId: string;
  tokenIatSeconds?: number;
  preloadedLookup?: DemoConfigLookupResult;
}): Promise<
  | { allowed: true }
  | { allowed: false; status: 401 | 403; code: string; message: string }
> {
  const lookup = params.preloadedLookup ?? (await getDemoAccountConfig());

  // If the Phase 5 table is not yet migrated or not yet initialized,
  // allow existing Phase 4 auth behavior without breaking requests.
  if (lookup.status !== "found") {
    return { allowed: true };
  }

  const { config } = lookup;

  if (!config.isEnabled) {
    return {
      allowed: false,
      status: 403,
      code: "DEMO_DISABLED",
      message: "Demo access is currently disabled by the administrator.",
    };
  }

  if (
    isTokenIssuedBeforeInvalidation(
      params.tokenIatSeconds,
      config.sessionInvalidatedAt
    )
  ) {
    return {
      allowed: false,
      status: 401,
      code: "SESSION_REVOKED",
      message: "Your demo session has been revoked. Please sign in again.",
    };
  }

  return { allowed: true };
}

/**
 * Resolves the internal Supabase Auth email strictly server-side from the
 * authoritative demo `userId`. Never depends on a stale `DEMO_ACCOUNT_EMAIL`.
 * Rejects any Super Admin or production owner identity.
 */
async function resolveInternalDemoEmailByUserId(userId: string): Promise<string | null> {
  const hasDbUrl =
    getDbMode() === "demo"
      ? Boolean(process.env.DEMO_DATABASE_URL?.trim() || process.env.DATABASE_URL?.trim())
      : Boolean(process.env.DATABASE_URL?.trim());
  if (!hasDbUrl) {
    return null;
  }
  const ownerEmail = getConfiguredOwnerEmail();
  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, isSuperAdmin: true },
  });

  if (!dbUser || dbUser.isSuperAdmin) {
    return null;
  }

  const dbEmail = normalizeEmail(dbUser.email);
  if (!dbEmail || (ownerEmail && dbEmail === ownerEmail)) {
    return null;
  }

  // Prefer the live Supabase Auth email when service role credentials are available
  const { url: supabaseUrl, serviceRoleKey } = getSupabaseServiceConfig(
    getDbMode()
  );
  if (supabaseUrl && serviceRoleKey) {
    try {
      const { createClient } = await import("@supabase/supabase-js");
      const sbAdmin = createClient(supabaseUrl, serviceRoleKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await sbAdmin.auth.admin.getUserById(userId);
      if (!error && data?.user?.email) {
        const authEmail = normalizeEmail(data.user.email);
        if (authEmail && (!ownerEmail || authEmail !== ownerEmail)) {
          return authEmail;
        }
      }
    } catch {
      // Fall back to the verified database User record email for the same authoritative userId
    }
  }

  return dbEmail;
}

/**
 * Resolves a login identifier (public demo username) against the database-backed
 * `DemoAccountConfig` and resolves the internal Supabase Auth email strictly
 * server-side via the authoritative demo `userId`. Never matches the
 * production owner email and respects the persisted `isEnabled` flag.
 */
export async function resolveDemoLoginState(identifier: string): Promise<{
  isDemoIdentifier: boolean;
  enabled: boolean;
  userId: string | null;
  email: string | null;
  migrationMissing?: boolean;
}> {
  const normalized = normalizeEmail(identifier);
  if (!normalized) {
    return { isDemoIdentifier: false, enabled: false, userId: null, email: null };
  }

  const ownerEmail = getConfiguredOwnerEmail();
  if (ownerEmail && normalized === ownerEmail) {
    return { isDemoIdentifier: false, enabled: false, userId: null, email: null };
  }

  const envDemo = getConfiguredDemoIdentity();
  const lookup = await getDemoAccountConfig();

  if (lookup.status === "found") {
    const { config } = lookup;
    const matchesDbUsername = normalizeEmail(config.username) === normalized;
    const authoritativeUserId = config.userId || envDemo.userId;

    // Resolve internal email server-side using the authoritative demo userId
    const resolvedEmail = authoritativeUserId
      ? await resolveInternalDemoEmailByUserId(authoritativeUserId)
      : null;

    if (!matchesDbUsername) {
      return { isDemoIdentifier: false, enabled: false, userId: null, email: null };
    }

    if (!resolvedEmail) {
      return { isDemoIdentifier: true, enabled: false, userId: authoritativeUserId ?? null, email: null };
    }

    return {
      isDemoIdentifier: true,
      enabled: config.isEnabled,
      userId: authoritativeUserId ?? null,
      email: resolvedEmail,
    };
  }

  // Fallback to bootstrap env identity only when DemoAccountConfig table/row is not yet present
  const matchesEnvUsername = Boolean(
    (envDemo.username && normalized === envDemo.username) || normalized === "demo"
  );
  if (!matchesEnvUsername) {
    return { isDemoIdentifier: false, enabled: false, userId: null, email: null };
  }

  const resolvedEmail =
    (envDemo.userId ? await resolveInternalDemoEmailByUserId(envDemo.userId) : null) ||
    envDemo.email;

  if (!resolvedEmail) {
    return { isDemoIdentifier: false, enabled: false, userId: null, email: null };
  }

  return {
    isDemoIdentifier: true,
    enabled: true,
    userId: envDemo.userId ?? null,
    email: resolvedEmail,
    migrationMissing: lookup.status === "migration_required",
  };
}

/**
 * Checks whether a user identity matches either the env-configured demo account
 * or the persisted DemoAccountConfig record in PostgreSQL. Never matches the owner.
 */
export async function isConfiguredOrPersistedDemoIdentity(user: {
  id?: string | null;
  email?: string | null;
} | null | undefined): Promise<boolean> {
  if (!user) return false;

  const ownerEmail = getConfiguredOwnerEmail();
  if (ownerEmail && user.email && normalizeEmail(user.email) === ownerEmail) {
    return false;
  }

  if (isDemoAccountIdentity(user)) {
    return true;
  }

  const lookup = await getDemoAccountConfig();
  if (lookup.status !== "found") {
    return false;
  }

  return Boolean(user.id && user.id.trim() === lookup.config.userId);
}

/**
 * Checks demo identity and access status in a single DemoAccountConfig read
 * per request (instead of querying the same singleton row twice).
 */
export async function resolveDemoIdentityAndAccess(params: {
  user: { id?: string | null; email?: string | null } | null | undefined;
  tokenIatSeconds?: number;
}): Promise<
  | { isDemo: false }
  | { isDemo: true; allowed: true }
  | { isDemo: true; allowed: false; status: 401 | 403; code: string; message: string }
> {
  const { user, tokenIatSeconds } = params;
  if (!user) return { isDemo: false };

  const ownerEmail = getConfiguredOwnerEmail();
  if (ownerEmail && user.email && normalizeEmail(user.email) === ownerEmail) {
    return { isDemo: false };
  }

  const envMatch = isDemoAccountIdentity(user);
  const lookup = await getDemoAccountConfig();
  const persistedMatch =
    lookup.status === "found" &&
    Boolean(user.id && user.id.trim() === lookup.config.userId);

  if (!envMatch && !persistedMatch) {
    return { isDemo: false };
  }

  const access = await checkDemoAccessAllowed({
    userId: user.id ?? "",
    tokenIatSeconds,
    preloadedLookup: lookup,
  });

  if (!access.allowed) {
    return { isDemo: true, ...access };
  }
  return { isDemo: true, allowed: true };
}

/**
 * Records a non-secret audit event in DemoManagementAuditLog.
 * Never pass plaintext passwords, tokens, or service keys in `metadata`.
 */
export async function writeDemoAuditLog(params: {
  actorUserId: string;
  actorEmail: string;
  targetUserId?: string | null;
  targetTenantId?: string | null;
  action: DemoAuditAction;
  metadata?: Record<string, string | number | boolean | null | Record<string, number>>;
}): Promise<void> {
  try {
    await prisma.demoManagementAuditLog.create({
      data: {
        actorUserId: params.actorUserId,
        actorEmail: normalizeEmail(params.actorEmail),
        targetUserId: params.targetUserId ?? null,
        targetTenantId: params.targetTenantId ?? null,
        action: params.action,
        metadata: params.metadata ?? undefined,
      },
    });
  } catch (error) {
    if (isMissingDemoTableError(error)) {
      return;
    }
    console.warn("[DemoManagement] Failed to record audit event:", params.action);
  }
}
