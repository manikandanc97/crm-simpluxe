import { NextResponse, type NextRequest } from "next/server";
import { invalidateAuthContextCache, requireAuthContext } from "@/lib/server/auth-context";
import { decryptField, encryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function formatWorkspace(tenant: {
  name: string;
  taxId: string | null;
  address: string | null;
  currency: string;
  timezone: string;
  logo: string | null;
  brandPrimaryColor: string | null;
  plan: string;
} | null) {
  return {
    name: tenant?.name || "Simpluxe CRM Workspace",
    taxId: decryptField(tenant?.taxId) || "",
    address: decryptField(tenant?.address) || "",
    currency: tenant?.currency || "INR",
    timezone: tenant?.timezone || "ist",
    logo: tenant?.logo || null,
    brandPrimaryColor: tenant?.brandPrimaryColor || null,
    plan: tenant?.plan || "free",
  };
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const tenant = await prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: {
        name: true,
        taxId: true,
        address: true,
        currency: true,
        timezone: true,
        logo: true,
        brandPrimaryColor: true,
        plan: true,
      },
    });

    return NextResponse.json({
      success: true,
      data: formatWorkspace(tenant),
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);

    const canEdit =
      ctx.role.name === "ADMIN" || ctx.tenantUser.isOrgOwner || ctx.user.isSuperAdmin;
    if (!canEdit) {
      throw new ApiError(403, "Only workspace administrators can update workspace settings.");
    }

    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      taxId?: string;
      address?: string;
      currency?: string;
      timezone?: string;
      logo?: string;
      brandPrimaryColor?: string;
    };

    const updated = await prisma.tenant.update({
      where: { id: ctx.tenantId },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.taxId !== undefined ? { taxId: encryptField(body.taxId) } : {}),
        ...(body.address !== undefined ? { address: encryptField(body.address) } : {}),
        ...(body.currency !== undefined ? { currency: body.currency } : {}),
        ...(body.timezone !== undefined ? { timezone: body.timezone } : {}),
        ...(body.logo !== undefined ? { logo: body.logo } : {}),
        ...(body.brandPrimaryColor !== undefined
          ? { brandPrimaryColor: body.brandPrimaryColor }
          : {}),
      },
      select: {
        name: true,
        taxId: true,
        address: true,
        currency: true,
        timezone: true,
        logo: true,
        brandPrimaryColor: true,
        plan: true,
      },
    });

    invalidateAuthContextCache(ctx.user.id);

    return NextResponse.json({
      success: true,
      data: formatWorkspace(updated),
    });
  } catch (error) {
    return handleApiError(error);
  }
}
