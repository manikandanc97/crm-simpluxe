import crypto from "node:crypto";
import { createClient as createSupabaseClient, type User as SupabaseAuthUser } from "@supabase/supabase-js";
import type { NextRequest } from "next/server";
import { createClient as createServerSupabaseClient } from "@/lib/supabase/server";
import { ApiError } from "./http";
import prisma from "./prisma";

export interface AuthContext {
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
  "/api/auth/mfa/",
  "/api/auth/sessions/",
  "/api/auth/privacy/",
  "/api/auth/logout",
] as const;

type PrismaUserWithMemberships = Awaited<ReturnType<typeof loadPrismaUserWithMemberships>>;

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

  return {
    id,
    email,
    phone,
    role,
    aud,
    app_metadata: appMetadata,
    user_metadata: userMetadata,
    created_at: "",
  } as SupabaseAuthUser;
}

export async function verifySupabaseUser(
  request: NextRequest,
  options?: { live?: boolean }
): Promise<SupabaseAuthUser> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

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
    return claimsToSupabaseUser(data.claims as Record<string, unknown>);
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
  return claimsToSupabaseUser(data.claims as Record<string, unknown>);
}

const membershipInclude = {
  memberships: {
    where: { status: "ACTIVE" as const },
    orderBy: { createdAt: "asc" as const },
    include: {
      role: {
        include: {
          permissions: true,
        },
      },
      tenant: true,
    },
  },
};

export async function loadPrismaUserWithMemberships(supabaseUser: SupabaseAuthUser) {
  let dbUser = await prisma.user.findUnique({
    where: { id: supabaseUser.id },
    include: membershipInclude,
  });

  const isVerifiedEmail =
    Boolean(supabaseUser.email_confirmed_at) ||
    supabaseUser.user_metadata?.email_verified !== false;

  if (!dbUser && supabaseUser.email && isVerifiedEmail) {
    const normalizedEmail = supabaseUser.email.toLowerCase().trim();
    const emailUser = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: "insensitive" } },
      include: membershipInclude,
    });

    if (emailUser) {
      dbUser = await prisma.user.update({
        where: { id: emailUser.id },
        data: { id: supabaseUser.id },
        include: membershipInclude,
      });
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
}> {
  const canCache = !options?.skipCache && shouldUseAuthCache(request);
  const cacheKey = canCache ? getCacheKeyFromRequest(request) : null;
  const now = Date.now();

  if (cacheKey) {
    const cached = authContextCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return { supabaseUser: cached.supabaseUser, dbUser: cached.dbUser };
    }
    if (cached) {
      authContextCache.delete(cacheKey);
    }
  }

  const useLiveUser = Boolean(options?.skipCache) || requiresLiveSupabaseUser(request);
  const supabaseUser = await verifySupabaseUser(request, { live: useLiveUser });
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

  return { supabaseUser, dbUser };
}

export async function requireAuthContext(request: NextRequest): Promise<AuthContext> {
  const { dbUser } = await resolveVerifiedAuthPair(request);

  if (!dbUser) {
    throw new ApiError(403, "NEEDS_ONBOARDING", "NEEDS_ONBOARDING");
  }

  if (dbUser.status !== "ACTIVE") {
    throw new ApiError(
      403,
      "Your account has been suspended. Please contact your administrator."
    );
  }

  const requestedTenantId =
    request.headers.get("x-tenant-id")?.trim() ||
    request.headers.get("X-Tenant-Id")?.trim() ||
    null;

  if (!dbUser.memberships || dbUser.memberships.length === 0) {
    throw new ApiError(403, "NEEDS_ONBOARDING", "NEEDS_ONBOARDING");
  }

  const membership = requestedTenantId
    ? dbUser.memberships.find((m) => m.tenantId === requestedTenantId)
    : dbUser.memberships[0];

  if (!membership) {
    throw new ApiError(403, "Invalid or unauthorized tenant");
  }

  if (!membership.role) {
    throw new ApiError(403, "NEEDS_ONBOARDING", "NEEDS_ONBOARDING");
  }

  if (membership.tenant.status === "SUSPENDED") {
    throw new ApiError(
      403,
      "Your organization account is suspended. Please contact platform support."
    );
  }

  return {
    user: {
      id: dbUser.id,
      name: dbUser.name,
      email: dbUser.email,
      phone: dbUser.phone,
      avatar: dbUser.avatar,
      status: dbUser.status,
      mustResetPassword: dbUser.mustResetPassword,
      isSuperAdmin: dbUser.isSuperAdmin,
    },
    tenantId: membership.tenantId,
    tenantUser: {
      id: membership.id,
      tenantId: membership.tenantId,
      userId: membership.userId,
      roleId: membership.roleId,
      departmentId: membership.departmentId,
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
