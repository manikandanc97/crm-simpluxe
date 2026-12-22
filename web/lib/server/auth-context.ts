import crypto from "node:crypto";
import { createClient as createSupabaseClient, type User as SupabaseAuthUser } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { createClient as createServerSupabaseClient } from "@/lib/supabase/server";
import { DB_MODE_COOKIE, getSupabasePublicConfig } from "@/lib/supabase/config";
import {
  assertAuthorizedOwner,
  getConfiguredOwnerEmail,
  isAuthorizedOwnerUser,
  requireConfiguredOwnerEmail,
} from "./auth/owner";
import { checkDemoMutationRateLimitDistributed } from "./auth/rate-limit";
import {
  checkDemoAccessAllowed,
  isConfiguredOrPersistedDemoIdentity,
} from "./demo/config";
import { ApiError } from "./http";
import prisma from "./prisma";

export interface AuthContext {
  isDemo: boolean;
  user: {
    id: string;
    name: string;
    email: string;
    phone: string | null;
    avatar: string | null;
    status: string;
    mustResetPassword: boolean;
    isSuperAdmin: boolean;
  };
  tenantId: string;
  tenantUser: {
    id: string;
    tenantId: string;
    userId: string;
    roleId: string;
    departmentId: string | null;
    designation: string | null;
    dataScope: string | null;
    isOrgOwner: boolean;
    status: string;
    tenant: {
      id: string;
      name: string;
      slug: string;
      plan: string;
      status: string;
      logo: string | null;
      brandPrimaryColor: string | null;
      currency: string;
      timezone: string;
      taxId: string | null;
      address: string | null;
    };
  };
  role: {
    id: string;
    name: string;
    permissions: Array<{
      module: string;
      action: string | null;
      scope: string;
      hasAccess: boolean;
    }>;
  };
}

const AUTH_CACHE_TTL_MS = 12_000;
const AUTH_CACHE_MAX_ENTRIES = 200;

const AUTH_CACHE_SKIP_PREFIXES = [
  "/api/auth/account",
  "/api/auth/demo-account",
  "/api/auth/mfa/",
  "/api/auth/sessions/",
  "/api/auth/privacy/",
  "/api/auth/logout",
] as const;

type PrismaUserWithMemberships = {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatar: string | null;
  status: string;
  securityStatus: string;
  mustResetPassword: boolean;
  isSuperAdmin: boolean;
  notificationPrefs: unknown;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  memberships: Array<{
    id: string;
    tenantId: string;
    userId: string;
    roleId: string;
    departmentId: string | null;
    reportingManagerId: string | null;
    branchId: string | null;
    designation: string | null;
    dataScope: string | null;
    isOrgOwner: boolean;
    status: string;
    joinedAt: Date | string;
    releasedAt: Date | string | null;
    createdAt: Date | string;
    updatedAt: Date | string;
    role: {
      id: string;
      tenantId: string;
      name: string;
      description: string | null;
      color: string | null;
      priority: number;
      isSystem: boolean;
      isActive: boolean;
      createdAt: Date | string;
      updatedAt: Date | string;
      permissions: Array<{
        roleId: string;
        module: string;
        action: string | null;
        scope: string;
        hasAccess: boolean;
      }>;
    };
    tenant: {
      id: string;
      name: string;
      slug: string;
      plan: string;
      status: string;
      logo: string | null;
      brandPrimaryColor: string | null;
      currency: string;
      timezone: string;
      taxId: string | null;
      address: string | null;
    };
  }>;
} | null;

interface AuthCacheEntry {
  userId: string;
  supabaseUser: SupabaseAuthUser;
  dbUser: PrismaUserWithMemberships;
  expiresAt: number;
}

const authContextCache = new Map<string, AuthCacheEntry>();

function hashTokenKey(rawMaterial: string): string {
  return crypto.createHash("sha256").update(rawMaterial).digest("hex");
}

function getCacheKeyFromRequest(request: NextRequest): string | null {
  const bearerToken = extractBearerToken(request);
  if (bearerToken) {
    return hashTokenKey(`bearer:${bearerToken}`);
  }

  const authCookies = request.cookies
    .getAll()
    .filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token") && c.value.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (authCookies.length === 0) {
    return null;
  }

  const serialized = authCookies.map((c) => `${c.name}=${c.value}`).join(";");
  return hashTokenKey(`cookie:${serialized}`);
}

function shouldUseAuthCache(request: NextRequest): boolean {
  if (request.method !== "GET") {
    return false;
  }
  const pathname = request.nextUrl.pathname;
  if (AUTH_CACHE_SKIP_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return false;
  }
  return true;
}

function sweepAuthCache(now: number) {
  for (const [key, entry] of authContextCache.entries()) {
    if (entry.expiresAt <= now) {
      authContextCache.delete(key);
    }
  }
  while (authContextCache.size >= AUTH_CACHE_MAX_ENTRIES) {
    const oldestKey = authContextCache.keys().next().value;
    if (!oldestKey) break;
    authContextCache.delete(oldestKey);
  }
}

export function invalidateAuthContextCache(userId?: string): void {
  if (!userId) {
    authContextCache.clear();
    return;
  }
  for (const [key, entry] of authContextCache.entries()) {
    if (entry.userId === userId) {
      authContextCache.delete(key);
    }
  }
}

function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

function decodeJwtIatFromToken(token: string | null | undefined): number | undefined {
  if (!token) return undefined;
  try {
    const parts = token.split(".");
    if (parts.length < 2) return undefined;
    const payload = JSON.parse(
      Buffer.from(parts[1], "base64url").toString("utf8")
    ) as { iat?: unknown };
    return typeof payload.iat === "number" && Number.isFinite(payload.iat)
      ? payload.iat
      : undefined;
  } catch {
    return undefined;
  }
}

function extractTokenIatSeconds(request: NextRequest): number | undefined {
  const bearer = extractBearerToken(request);
  if (bearer) {
    return decodeJwtIatFromToken(bearer);
  }

  // Fallback: inspect Supabase SSR auth cookie JWT payload
  const authCookies = request.cookies
    .getAll()
    .filter((c) => c.name.startsWith("sb-") && c.name.includes("auth-token") && c.value.length > 0)
    .sort((a, b) => a.name.localeCompare(b.name));

  if (authCookies.length === 0) {
    return undefined;
  }

  const combined = authCookies.map((c) => c.value).join("");
  const raw = combined.startsWith("base64-")
    ? (() => {
        try {
          return Buffer.from(combined.slice(7), "base64url").toString("utf8");
        } catch {
          return "";
        }
      })()
    : combined;

  try {
    const parsed = JSON.parse(raw) as unknown;
    const accessToken = Array.isArray(parsed)
      ? (typeof parsed[0] === "string" ? parsed[0] : undefined)
      : (parsed && typeof parsed === "object" && "access_token" in parsed && typeof (parsed as { access_token?: unknown }).access_token === "string"
          ? (parsed as { access_token: string }).access_token
          : undefined);
    return decodeJwtIatFromToken(accessToken);
  } catch {
    return undefined;
  }
}

function requiresLiveSupabaseUser(request: NextRequest): boolean {
  const pathname = request.nextUrl.pathname;
  if (AUTH_CACHE_SKIP_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return true;
  }
  if (pathname === "/api/auth/me" && request.method !== "GET") {
    return true;
  }
  return false;
}

function claimsToSupabaseUser(claims: Record<string, unknown>): SupabaseAuthUser {
  const id = typeof claims.sub === "string" ? claims.sub : "";
  const email = typeof claims.email === "string" ? claims.email : undefined;
  const userMetadata =
    claims.user_metadata && typeof claims.user_metadata === "object"
      ? (claims.user_metadata as Record<string, unknown>)
      : {};
  const appMetadata =
    claims.app_metadata && typeof claims.app_metadata === "object"
      ? (claims.app_metadata as Record<string, unknown>)
      : {};
  const role = typeof claims.role === "string" ? claims.role : undefined;
  const aud = typeof claims.aud === "string" ? claims.aud : "authenticated";
  const phone = typeof claims.phone === "string" ? claims.phone : undefined;
  // Never trust user_metadata.email_verified; only use top-level signed JWT claim.
  const emailConfirmedAt =
    claims.email_verified === true
      ? "verified"
      : undefined;

  return {
    id,
    email,
    phone,
    role,
    aud,
    email_confirmed_at: emailConfirmedAt,
    app_metadata: appMetadata,
    user_metadata: userMetadata,
    created_at: "",
  } as SupabaseAuthUser;
}

export async function verifySupabaseUser(
  request: NextRequest,
  options?: { live?: boolean }
): Promise<SupabaseAuthUser> {
  const dbMode =
    request.cookies.get(DB_MODE_COOKIE)?.value === "demo" ? "demo" : "prod";
  const { url: supabaseUrl, anonKey: supabaseAnonKey } =
    getSupabasePublicConfig(dbMode);

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new ApiError(500, "Supabase authentication is not configured.");
  }

  const useLiveUser = options?.live ?? requiresLiveSupabaseUser(request);
  const bearerToken = extractBearerToken(request);

  if (bearerToken) {
    const supabase = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    if (useLiveUser) {
      const { data, error } = await supabase.auth.getUser(bearerToken);
      if (error || !data.user) {
        throw new ApiError(401, "Invalid or expired authentication token.");
      }
      return data.user;
    }

    const { data, error } = await supabase.auth.getClaims(bearerToken);
    if (error || !data?.claims?.sub) {
      throw new ApiError(401, "Invalid or expired authentication token.");
    }
    const claimsUser = claimsToSupabaseUser(data.claims as Record<string, unknown>);
    // Supabase JWTs often omit top-level email_verified; verify live with Supabase Auth
    // rather than trusting user_metadata or falsely rejecting the authorized Google owner.
    if (!claimsUser.email_confirmed_at) {
      const { data: liveData, error: liveErr } = await supabase.auth.getUser(bearerToken);
      if (!liveErr && liveData?.user) {
        return liveData.user;
      }
    }
    return claimsUser;
  }

  // Fallback to Supabase SSR session cookie
  const serverSupabase = await createServerSupabaseClient();
  if (useLiveUser) {
    const { data, error } = await serverSupabase.auth.getUser();
    if (error || !data.user) {
      throw new ApiError(401, "Authentication required.");
    }
    return data.user;
  }

  const { data, error } = await serverSupabase.auth.getClaims();
  if (error || !data?.claims?.sub) {
    throw new ApiError(401, "Authentication required.");
  }
  const claimsUser = claimsToSupabaseUser(data.claims as Record<string, unknown>);
  if (!claimsUser.email_confirmed_at) {
    const { data: liveData, error: liveErr } = await serverSupabase.auth.getUser();
    if (!liveErr && liveData?.user) {
      return liveData.user;
    }
  }
  return claimsUser;
}

interface RawAuthUserRow {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  avatar: string | null;
  status: string;
  securityStatus: string;
  mustResetPassword: boolean;
  isSuperAdmin: boolean;
  notificationPrefs: unknown;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  memberships: Array<{
    id: string;
    tenantId: string;
    userId: string;
    roleId: string;
    departmentId: string | null;
    reportingManagerId: string | null;
    branchId: string | null;
    designation: string | null;
    dataScope: string | null;
    isOrgOwner: boolean;
    status: string;
    joinedAt: string;
    releasedAt: string | null;
    createdAt: string;
    updatedAt: string;
    role: {
      id: string;
      tenantId: string;
      name: string;
      description: string | null;
      color: string | null;
      priority: number;
      isSystem: boolean;
      isActive: boolean;
      createdAt: string;
      updatedAt: string;
      permissions: Array<{
        roleId: string;
        module: string;
        action: string | null;
        scope: string;
        hasAccess: boolean;
      }>;
    };
    tenant: {
      id: string;
      name: string;
      slug: string;
      plan: string;
      status: string;
      logo: string | null;
      brandPrimaryColor: string | null;
      currency: string;
      timezone: string;
      taxId: string | null;
      address: string | null;
    };
  }> | null;
}

/**
 * Loads the User + active TenantUser memberships + Role + RolePermissions + Tenant
 * in a single PostgreSQL round-trip (eliminating Prisma's 3-4 sequential include queries).
 */
async function loadUserWithMembershipsSingleQuery(where: {
  id?: string;
  ownerEmail?: string;
}): Promise<PrismaUserWithMemberships> {
  const rows = where.id
    ? await prisma.$queryRaw<RawAuthUserRow[]>`
        SELECT
          u."id", u."name", u."email", u."phone", u."avatar", u."status",
          u."securityStatus", u."mustResetPassword", u."isSuperAdmin",
          u."notificationPrefs", u."deletedAt", u."createdAt", u."updatedAt",
          COALESCE(
            (
              SELECT json_agg(m_row ORDER BY m_row."createdAt" ASC)
              FROM (
                SELECT
                  tu."id", tu."tenantId", tu."userId", tu."roleId",
                  tu."reportingManagerId", tu."branchId",
                  tu."designation", tu."dataScope", tu."isOrgOwner",
                  tu."status", tu."joinedAt", tu."releasedAt",
                  tu."createdAt", tu."updatedAt",
                  json_build_object(
                    'id', r."id", 'tenantId', r."tenantId", 'name', r."name",
                    'description', r."description", 'color', r."color",
                    'priority', r."priority", 'isSystem', r."isSystem",
                    'isActive', r."isActive", 'createdAt', r."createdAt",
                    'updatedAt', r."updatedAt",
                    'permissions', COALESCE(
                      (SELECT json_agg(json_build_object(
                        'roleId', rp."roleId", 'module', rp."module",
                        'action', rp."action", 'scope', rp."scope", 'hasAccess', rp."hasAccess"
                      )) FROM "RolePermission" rp WHERE rp."roleId" = r."id"),
                      '[]'::json
                    )
                  ) AS role,
                  json_build_object(
                    'id', t."id", 'name', t."name", 'slug', t."slug",
                    'plan', t."plan", 'status', t."status", 'logo', t."logo",
                    'brandPrimaryColor', t."brandPrimaryColor",
                    'currency', t."currency", 'timezone', t."timezone",
                    'taxId', t."taxId", 'address', t."address"
                  ) AS tenant
                FROM "TenantUser" tu
                JOIN "Role" r ON r."id" = tu."roleId"
                JOIN "Tenant" t ON t."id" = tu."tenantId"
                WHERE tu."userId" = u."id" AND tu."status" = 'ACTIVE'
              ) m_row
            ),
            '[]'::json
          ) AS memberships
        FROM "User" u
        WHERE u."id" = ${where.id}
        LIMIT 1
      `
    : where.ownerEmail
      ? await prisma.$queryRaw<RawAuthUserRow[]>`
          SELECT
            u."id", u."name", u."email", u."phone", u."avatar", u."status",
            u."securityStatus", u."mustResetPassword", u."isSuperAdmin",
            u."notificationPrefs", u."deletedAt", u."createdAt", u."updatedAt",
            COALESCE(
              (
                SELECT json_agg(m_row ORDER BY m_row."createdAt" ASC)
                FROM (
                  SELECT
                    tu."id", tu."tenantId", tu."userId", tu."roleId",
                    tu."reportingManagerId", tu."branchId",
                    tu."designation", tu."dataScope", tu."isOrgOwner",
                    tu."status", tu."joinedAt", tu."releasedAt",
                    tu."createdAt", tu."updatedAt",
                    json_build_object(
                      'id', r."id", 'tenantId', r."tenantId", 'name', r."name",
                      'description', r."description", 'color', r."color",
                      'priority', r."priority", 'isSystem', r."isSystem",
                      'isActive', r."isActive", 'createdAt', r."createdAt",
                      'updatedAt', r."updatedAt",
                      'permissions', COALESCE(
                        (SELECT json_agg(json_build_object(
                          'roleId', rp."roleId", 'module', rp."module",
                          'action', rp."action", 'scope', rp."scope", 'hasAccess', rp."hasAccess"
                        )) FROM "RolePermission" rp WHERE rp."roleId" = r."id"),
                        '[]'::json
                      )
                    ) AS role,
                    json_build_object(
                      'id', t."id", 'name', t."name", 'slug', t."slug",
                      'plan', t."plan", 'status', t."status", 'logo', t."logo",
                      'brandPrimaryColor', t."brandPrimaryColor",
                      'currency', t."currency", 'timezone', t."timezone",
                      'taxId', t."taxId", 'address', t."address"
                    ) AS tenant
                  FROM "TenantUser" tu
                  JOIN "Role" r ON r."id" = tu."roleId"
                  JOIN "Tenant" t ON t."id" = tu."tenantId"
                  WHERE tu."userId" = u."id" AND tu."status" = 'ACTIVE'
                ) m_row
              ),
              '[]'::json
            ) AS memberships
          FROM "User" u
          WHERE LOWER(u."email") = LOWER(${where.ownerEmail})
          LIMIT 1
        `
      : [];

  const row = rows[0];
  if (!row) return null;
  return {
    ...row,
    memberships: Array.isArray(row.memberships) ? row.memberships : [],
  };
}

export async function loadPrismaUserWithMemberships(supabaseUser: SupabaseAuthUser) {
  let dbUser = await loadUserWithMembershipsSingleQuery({ id: supabaseUser.id });

  // Never trust user_metadata for email verification and never rebind arbitrary users.
  // Only allow matching the existing owner record by verified Google email if IDs differ.
  if (!dbUser && isAuthorizedOwnerUser(supabaseUser)) {
    const ownerEmail = getConfiguredOwnerEmail();
    if (ownerEmail) {
      const emailUser = await loadUserWithMembershipsSingleQuery({ ownerEmail });

      if (emailUser) {
        dbUser = emailUser;
      }
    }
  }

  return dbUser;
}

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
      const isDemo = await isConfiguredOrPersistedDemoIdentity(cached.supabaseUser);
      if (isDemo) {
        const access = await checkDemoAccessAllowed({
          userId: cached.supabaseUser.id,
          tokenIatSeconds: extractTokenIatSeconds(request),
        });
        if (!access.allowed) {
          authContextCache.delete(cacheKey);
          throw new ApiError(access.status, access.message, access.code);
        }
      } else {
        assertAuthorizedOwner(cached.supabaseUser);
      }
      return {
        supabaseUser: cached.supabaseUser,
        dbUser: cached.dbUser,
        isDemo,
      };
    }
    if (cached) {
      authContextCache.delete(cacheKey);
    }
  }

  const useLiveUser = Boolean(options?.skipCache) || requiresLiveSupabaseUser(request);
  const supabaseUser = await verifySupabaseUser(request, { live: useLiveUser });

  const isDemo = await isConfiguredOrPersistedDemoIdentity(supabaseUser);
  if (isDemo) {
    const access = await checkDemoAccessAllowed({
      userId: supabaseUser.id,
      tokenIatSeconds: extractTokenIatSeconds(request),
    });
    if (!access.allowed) {
      invalidateAuthContextCache(supabaseUser.id);
      throw new ApiError(access.status, access.message, access.code);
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
