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

function extractBearerToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
  if (!authHeader) return null;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  return match?.[1]?.trim() || null;
}

export async function verifySupabaseUser(request: NextRequest): Promise<SupabaseAuthUser> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;

  if (!supabaseUrl || !supabaseAnonKey) {
    throw new ApiError(500, "Supabase authentication is not configured.");
  }

  const bearerToken = extractBearerToken(request);

  if (bearerToken) {
    const supabase = createSupabaseClient(supabaseUrl, supabaseAnonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await supabase.auth.getUser(bearerToken);
    if (error || !data.user) {
      throw new ApiError(401, "Invalid or expired authentication token.");
    }
    return data.user;
  }

  // Fallback to Supabase SSR session cookie
  const serverSupabase = await createServerSupabaseClient();
  const { data, error } = await serverSupabase.auth.getUser();
  if (error || !data.user) {
    throw new ApiError(401, "Authentication required.");
  }
  return data.user;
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

export async function requireAuthContext(request: NextRequest): Promise<AuthContext> {
  const supabaseUser = await verifySupabaseUser(request);
  const dbUser = await loadPrismaUserWithMemberships(supabaseUser);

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
