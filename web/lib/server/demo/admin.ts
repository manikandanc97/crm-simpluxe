import { createClient, type User as SupabaseAuthUser } from "@supabase/supabase-js";
import { invalidateAuthContextCache } from "@/lib/server/auth-context";
import { getDbMode } from "@/lib/server/db-context";
import { getSupabaseServiceConfig } from "@/lib/server/supabase-service-config";
import {
  getConfiguredDemoIdentity,
  getConfiguredOwnerEmail,
  normalizeEmail,
} from "@/lib/server/auth/owner";
import {
  DEMO_CONFIG_KEY,
  DEMO_TENANT_SLUG,
  getDemoAccountConfig,
} from "@/lib/server/demo/config";
import { ApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

const DEMO_EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DISABLED_BAN_DURATION = "876000h";

export function getServiceRoleAdminClient() {
  const { url: supabaseUrl, serviceRoleKey } = getSupabaseServiceConfig(
    getDbMode()
  );

  if (!supabaseUrl || !serviceRoleKey) {
    return null;
  }

  return createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

export async function resolveDemoAuthUser(
  supabaseAdmin: NonNullable<ReturnType<typeof getServiceRoleAdminClient>>
): Promise<{
  configured: boolean;
  user: SupabaseAuthUser | null;
  configSource: "DEMO_ACCOUNT_CONFIG" | "DEMO_ACCOUNT_USER_ID" | "DEMO_ACCOUNT_EMAIL" | null;
}> {
  const dbConfig = await getDemoAccountConfig();
  if (dbConfig.status === "found" && dbConfig.config.userId) {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(
      dbConfig.config.userId
    );
    if (!error && data?.user) {
      return {
        configured: true,
        user: data.user,
        configSource: "DEMO_ACCOUNT_CONFIG",
      };
    }
  }

  const demo = getConfiguredDemoIdentity();

  if (!demo.userId && !demo.email) {
    return { configured: false, user: null, configSource: null };
  }

  if (demo.userId) {
    const { data, error } = await supabaseAdmin.auth.admin.getUserById(demo.userId);
    if (error || !data?.user) {
      return { configured: true, user: null, configSource: "DEMO_ACCOUNT_USER_ID" };
    }
    return { configured: true, user: data.user, configSource: "DEMO_ACCOUNT_USER_ID" };
  }

  const targetEmail = demo.email!;
  let page = 1;
  const perPage = 100;
  while (page <= 10) {
    const { data, error } = await supabaseAdmin.auth.admin.listUsers({
      page,
      perPage,
    });
    if (error || !data?.users?.length) break;
    const match = data.users.find((u) => normalizeEmail(u.email) === targetEmail);
    if (match) {
      return { configured: true, user: match, configSource: "DEMO_ACCOUNT_EMAIL" };
    }
    if (data.users.length < perPage) break;
    page += 1;
  }

  return { configured: true, user: null, configSource: "DEMO_ACCOUNT_EMAIL" };
}

/**
 * Validates that the demo target tenant exists, is strictly the isolated demo
 * workspace (`simpluxe-demo`), and is not a platform tenant.
 */
export async function resolveVerifiedDemoTenant(demoUserId: string) {
  const tenant = await prisma.tenant.findUnique({
    where: { slug: DEMO_TENANT_SLUG },
    select: { id: true, slug: true, name: true, isPlatformTenant: true, currency: true },
  });

  if (!tenant) {
    throw new ApiError(
      404,
      `Isolated demo workspace "${DEMO_TENANT_SLUG}" was not found.`,
      "DEMO_TENANT_NOT_FOUND"
    );
  }

  if (tenant.isPlatformTenant || tenant.slug !== DEMO_TENANT_SLUG) {
    throw new ApiError(
      403,
      "Safety check failed: target workspace is not the isolated demo tenant.",
      "DEMO_ISOLATION_VIOLATION"
    );
  }

  const membership = await prisma.tenantUser.findUnique({
    where: { tenantId_userId: { tenantId: tenant.id, userId: demoUserId } },
    select: {
      id: true,
      user: { select: { id: true, email: true, isSuperAdmin: true, name: true, updatedAt: true } },
    },
  });

  if (!membership || membership.user.isSuperAdmin) {
    throw new ApiError(
      403,
      "Safety check failed: demo identity must be a non-Super-Admin member of the demo workspace.",
      "DEMO_ISOLATION_VIOLATION"
    );
  }

  return { tenant, membership, dbUser: membership.user };
}

/**
 * Validates the configurable demo login email format, prevents collisions with
 * the production owner account, and ensures uniqueness against non-demo users.
 */
export async function validateDemoUsername(params: {
  rawUsername: string;
  demoUserId: string;
}): Promise<string> {
  const email = normalizeEmail(params.rawUsername);

  if (!DEMO_EMAIL_PATTERN.test(email) || email.length > 128) {
    throw new ApiError(
      400,
      "Please enter a valid demo login email address.",
      "VALIDATION_ERROR"
    );
  }

  const ownerEmail = getConfiguredOwnerEmail();
  if (ownerEmail && email === ownerEmail) {
    throw new ApiError(
      400,
      "Demo login email cannot match the production owner email.",
      "USERNAME_COLLISION"
    );
  }

  const conflictingUser = await prisma.user.findFirst({
    where: {
      email: { equals: email, mode: "insensitive" },
      NOT: { id: params.demoUserId },
    },
    select: { id: true },
  });

  if (conflictingUser) {
    throw new ApiError(
      409,
      "This email address is already assigned to another account.",
      "USERNAME_CONFLICT"
    );
  }

  return email;
}

/**
 * Applies or removes a Supabase Auth ban on the demo account so Supabase Auth
 * itself enforces disabled access at sign-in and token refresh boundaries.
 */
export async function setDemoAuthBanStatus(
  supabaseAdmin: NonNullable<ReturnType<typeof getServiceRoleAdminClient>>,
  demoUserId: string,
  enabled: boolean
): Promise<void> {
  const banDuration = enabled ? "none" : DISABLED_BAN_DURATION;
  const { error } = await supabaseAdmin.auth.admin.updateUserById(demoUserId, {
    ban_duration: banDuration,
  });

  if (error) {
    throw new ApiError(
      502,
      error.message || "Failed to update demo account authentication status.",
      "SUPABASE_ADMIN_ERROR"
    );
  }
}

/**
 * Immediately revokes all demo sessions server-side:
 * 1. Bumps `DemoAccountConfig.sessionInvalidatedAt` so outstanding JWT access tokens
 *    issued earlier are rejected immediately on every protected API endpoint.
 * 2. Marks all active `UserSession` rows strictly for `demoUserId` as revoked.
 * 3. Invalidates the in-memory auth context cache strictly for `demoUserId`.
 * Never touches the production owner's sessions.
 */
export async function revokeDemoSessions(params: {
  demoUserId: string;
  actorUserId: string;
}): Promise<{ revokedCount: number; sessionInvalidatedAt: Date }> {
  const ownerEmail = getConfiguredOwnerEmail();
  const demoUser = await prisma.user.findUnique({
    where: { id: params.demoUserId },
    select: { id: true, email: true, isSuperAdmin: true },
  });

  if (
    !demoUser ||
    demoUser.id === params.actorUserId ||
    demoUser.isSuperAdmin ||
    (ownerEmail && normalizeEmail(demoUser.email) === ownerEmail)
  ) {
    throw new ApiError(
      403,
      "Refusing to revoke sessions for a protected or owner account.",
      "DEMO_ISOLATION_VIOLATION"
    );
  }

  const now = new Date();

  const sessionUpdate = await prisma.$transaction(async (tx) => {
    await tx.demoAccountConfig.update({
      where: { key: DEMO_CONFIG_KEY },
      data: {
        sessionInvalidatedAt: now,
        updatedByUserId: params.actorUserId,
      },
    });
    return tx.userSession.updateMany({
      where: {
        userId: params.demoUserId,
        revokedAt: null,
      },
      data: {
        revokedAt: now,
      },
    });
  });

  invalidateAuthContextCache(params.demoUserId);

  return {
    revokedCount: sessionUpdate.count,
    sessionInvalidatedAt: now,
  };
}
