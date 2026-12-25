import type { User as SupabaseAuthUser } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { assertAuthorizedOwner, requireConfiguredOwnerEmail } from "./auth/owner";
import { checkDemoMutationRateLimitDistributed } from "./auth/rate-limit";
import {
  AUTH_CACHE_TTL_MS,
  authContextCache,
  getCacheKeyFromRequest,
  invalidateAuthContextCache,
  shouldUseAuthCache,
  sweepAuthCache,
} from "./auth-context/cache";
import {
  extractTokenIatSeconds,
  requiresLiveSupabaseUser,
  verifySupabaseUser,
} from "./auth-context/tokens";
import type { AuthContext, PrismaUserWithMemberships } from "./auth-context/types";
import { loadPrismaUserWithMemberships } from "./auth-context/user-loader";
import { resolveDemoIdentityAndAccess } from "./demo/config";
import { ApiError } from "./http";

export {
  invalidateAuthContextCache,
  loadPrismaUserWithMemberships,
  verifySupabaseUser,
  type AuthContext,
};

export async function resolveVerifiedAuthPair(
  request: NextRequest,
  options?: { skipCache?: boolean }
): Promise<{
  supabaseUser: SupabaseAuthUser;
  dbUser: PrismaUserWithMemberships;
  isDemo: boolean;
}> {
  // Fail closed when SUPER_ADMIN_EMAIL is missing or invalid
  requireConfiguredOwnerEmail();

  const canCache = !options?.skipCache && shouldUseAuthCache(request);
  const cacheKey = canCache ? getCacheKeyFromRequest(request) : null;
  const now = Date.now();

  if (cacheKey) {
    const cached = authContextCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      const demoCheck = await resolveDemoIdentityAndAccess({
        user: cached.supabaseUser,
        tokenIatSeconds: extractTokenIatSeconds(request),
      });
      if (demoCheck.isDemo) {
        if (!demoCheck.allowed) {
          authContextCache.delete(cacheKey);
          throw new ApiError(demoCheck.status, demoCheck.message, demoCheck.code);
        }
      } else {
        assertAuthorizedOwner(cached.supabaseUser);
      }
      return {
        supabaseUser: cached.supabaseUser,
        dbUser: cached.dbUser,
        isDemo: demoCheck.isDemo,
      };
    }
    if (cached) {
      authContextCache.delete(cacheKey);
    }
  }

  const useLiveUser = Boolean(options?.skipCache) || requiresLiveSupabaseUser(request);
  const supabaseUser = await verifySupabaseUser(request, { live: useLiveUser });

  const demoCheck = await resolveDemoIdentityAndAccess({
    user: supabaseUser,
    tokenIatSeconds: extractTokenIatSeconds(request),
  });
  const isDemo = demoCheck.isDemo;
  if (demoCheck.isDemo) {
    if (!demoCheck.allowed) {
      invalidateAuthContextCache(supabaseUser.id);
      throw new ApiError(demoCheck.status, demoCheck.message, demoCheck.code);
    }
  } else {
    // Reject all non-demo sessions that are not the verified Google owner
    assertAuthorizedOwner(supabaseUser);
  }

  const dbUser = await loadPrismaUserWithMemberships(supabaseUser);

  if (cacheKey && dbUser) {
    sweepAuthCache(now);
    authContextCache.set(cacheKey, {
      userId: dbUser.id,
      supabaseUser,
      dbUser,
      expiresAt: now + AUTH_CACHE_TTL_MS,
    });
  }

  return { supabaseUser, dbUser, isDemo };
}

export async function requireAuthContext(request: NextRequest): Promise<AuthContext> {
  const { dbUser, isDemo } = await resolveVerifiedAuthPair(request);

  if (!dbUser) {
    throw new ApiError(
      403,
      "This account is not authorized to access Simpluxe CRM.",
      "UNAUTHORIZED_ACCOUNT"
    );
  }

  if (dbUser.status !== "ACTIVE") {
    throw new ApiError(
      403,
      "Your account has been suspended. Please contact your administrator."
    );
  }

  // Demo account must never receive production owner / Super Admin privileges
  const effectiveIsSuperAdmin = isDemo ? false : dbUser.isSuperAdmin;

  const requestedTenantId =
    request.headers.get("x-tenant-id")?.trim() ||
    request.headers.get("X-Tenant-Id")?.trim() ||
    null;

  if (!dbUser.memberships || dbUser.memberships.length === 0) {
    throw new ApiError(
      403,
      "No active workspace membership found for this account.",
      "UNAUTHORIZED_ACCOUNT"
    );
  }

  const membership = requestedTenantId
    ? dbUser.memberships.find((m) => m.tenantId === requestedTenantId)
    : dbUser.memberships[0];

  if (!membership) {
    throw new ApiError(403, "Invalid or unauthorized tenant");
  }

  if (!membership.role) {
    throw new ApiError(
      403,
      "No valid role assigned for this account.",
      "UNAUTHORIZED_ACCOUNT"
    );
  }

  if (membership.tenant.status === "SUSPENDED") {
    throw new ApiError(
      403,
      "Your organization account is suspended. Please contact platform support."
    );
  }

  // Apply demo workspace usage limits on mutating requests to prevent abuse
  const method = request.method.toUpperCase();
  if (
    isDemo &&
    method !== "GET" &&
    method !== "HEAD" &&
    method !== "OPTIONS" &&
    request.nextUrl.pathname !== "/api/auth/logout"
  ) {
    const limit = await checkDemoMutationRateLimitDistributed(dbUser.id, membership.tenantId);
    if (!limit.allowed) {
      throw new ApiError(
        429,
        `Demo workspace write limit reached. Please retry in ${limit.retryAfterSeconds}s.`,
        "DEMO_RATE_LIMITED"
      );
    }
  }

  return {
    isDemo,
    user: {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      phone: dbUser.phone,
      avatar: dbUser.avatar,
      status: dbUser.status,
      mustResetPassword: dbUser.mustResetPassword,
      isSuperAdmin: effectiveIsSuperAdmin,
    },
    tenantId: membership.tenantId,
    tenantUser: {
      id: membership.id,
      tenantId: membership.tenantId,
      userId: membership.userId,
      roleId: membership.roleId,
      departmentId: null,
      designation: membership.designation,
      dataScope: membership.dataScope,
      isOrgOwner: membership.isOrgOwner,
      status: membership.status,
      tenant: {
        id: membership.tenant.id,
        name: membership.tenant.name,
        slug: membership.tenant.slug,
        plan: membership.tenant.plan,
        status: membership.tenant.status,
        logo: membership.tenant.logo,
        brandPrimaryColor: membership.tenant.brandPrimaryColor,
        currency: membership.tenant.currency,
        timezone: membership.tenant.timezone,
        taxId: membership.tenant.taxId,
        address: membership.tenant.address,
      },
    },
    role: {
      id: membership.role.id,
      name: membership.role.name,
      permissions: membership.role.permissions.map((p) => ({
        module: p.module,
        action: p.action,
        scope: p.scope,
        hasAccess: p.hasAccess,
      })),
    },
  };
}
