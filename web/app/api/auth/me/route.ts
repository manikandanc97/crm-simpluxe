import { NextResponse, type NextRequest } from "next/server";
import {
  invalidateAuthContextCache,
  requireAuthContext,
  resolveVerifiedAuthPair,
} from "@/lib/server/auth-context";
import { isAuthorizedOwnerContext } from "@/lib/server/auth/owner";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const skipCache =
      request.headers.get("x-auth-refresh") === "1" ||
      request.nextUrl.searchParams.get("fresh") === "1";
    const { dbUser, supabaseUser, isDemo } = await resolveVerifiedAuthPair(request, { skipCache });

    if (!dbUser) {
      throw new ApiError(
        403,
        "This account is not authorized to access Simpluxe CRM.",
        "UNAUTHORIZED_ACCOUNT"
      );
    }

    const oauthMeta = (supabaseUser?.user_metadata || {}) as Record<string, unknown>;
    const rawOauthAvatar =
      (typeof oauthMeta.avatar_url === "string" && oauthMeta.avatar_url.trim()) ||
      (typeof oauthMeta.picture === "string" && oauthMeta.picture.trim()) ||
      null;
    const oauthAvatar =
      rawOauthAvatar && /^https:\/\//i.test(rawOauthAvatar) ? rawOauthAvatar : null;
    const effectiveAvatar = dbUser.avatar || oauthAvatar || null;

    const isVerifiedOwner =
      !isDemo &&
      isAuthorizedOwnerContext({
        id: dbUser.id,
        email: dbUser.email,
        isSuperAdmin: dbUser.isSuperAdmin,
      });

    if (isVerifiedOwner) {
      if (dbUser.status !== "ACTIVE") {
        throw new ApiError(403, "Your platform administrator account is suspended.");
      }

      const ownMembership = dbUser.memberships?.[0] ?? null;
      const ownCompanyWorkspace = ownMembership
        ? {
            tenantId: ownMembership.tenantId,
            companyName: ownMembership.tenant?.name || "My Company",
            companyLogo: ownMembership.tenant?.logo || null,
            brandPrimaryColor: ownMembership.tenant?.brandPrimaryColor || null,
            status: ownMembership.tenant?.status || "ACTIVE",
            role: ownMembership.role?.name || "ADMIN",
            isOrgOwner: Boolean(ownMembership.isOrgOwner),
            permissions: (ownMembership.role?.permissions || [])
              .filter((rp) => rp.hasAccess)
              .map((rp) => rp.module),
          }
        : null;

      return NextResponse.json({
        success: true,
        data: {
          user: {
            id: dbUser.id,
            name: dbUser.name,
            email: dbUser.email,
            phone: dbUser.phone,
            avatar: effectiveAvatar,
            status: dbUser.status,
            mustResetPassword: Boolean(dbUser.mustResetPassword),
            tenantId: null,
            companyName: "Simpluxe CRM Platform",
            role: "SUPER_ADMIN",
            isSuperAdmin: true,
            isDemoAccount: false,
            canManageDemoAccount: true,
            permissions: ["*"],
            ownCompanyWorkspace,
          },
        },
      });
    }

    if (dbUser.status !== "ACTIVE") {
      throw new ApiError(
        403,
        "Your account has been suspended. Please contact your administrator."
      );
    }

    if (!dbUser.memberships || dbUser.memberships.length === 0) {
      throw new ApiError(
        403,
        "No active workspace membership found for this account.",
        "UNAUTHORIZED_ACCOUNT"
      );
    }

    const requestedTenantId =
      request.headers.get("x-tenant-id")?.trim() ||
      request.headers.get("X-Tenant-Id")?.trim() ||
      null;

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

    if (membership.tenant?.status === "SUSPENDED") {
      throw new ApiError(
        403,
        "Your organization account is suspended. Please contact platform support."
      );
    }

    const permissions = (membership.role.permissions || [])
      .filter((rp) => rp.hasAccess)
      .map((rp) => rp.module);

    const safeRoleName =
      membership.role.name?.toUpperCase() === "SUPER_ADMIN"
        ? "MEMBER"
        : membership.role.name || "MEMBER";

    return NextResponse.json({
      success: true,
      data: {
        user: {
          id: dbUser.id,
          name: dbUser.name,
          email: dbUser.email,
          phone: dbUser.phone,
          avatar: effectiveAvatar,
          status: dbUser.status,
          mustResetPassword: Boolean(dbUser.mustResetPassword),
          tenantId: membership.tenantId,
          companyName: membership.tenant?.name || "My Workspace",
          companyLogo: membership.tenant?.logo || null,
          brandPrimaryColor: membership.tenant?.brandPrimaryColor || null,
          role: safeRoleName,
          isSuperAdmin: false,
          isDemoAccount: Boolean(isDemo),
          canManageDemoAccount: false,
          isOrgOwner: Boolean(membership.isOrgOwner),
          permissions,
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      phone?: string | null;
      avatar?: string | null;
    };

    const updated = await prisma.user.update({
      where: { id: ctx.user.id },
      data: {
        ...(body.name !== undefined && body.name.trim() ? { name: body.name.trim() } : {}),
        ...(body.phone !== undefined ? { phone: body.phone } : {}),
        ...(body.avatar !== undefined ? { avatar: body.avatar } : {}),
      },
    });

    invalidateAuthContextCache(ctx.user.id);

    return NextResponse.json({
      success: true,
      data: {
        user: updated,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
