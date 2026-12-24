import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { parseImageUploadFromRequest, uploadPublicImage } from "@/lib/server/storage";
import {
  DEFAULT_QUOTATION_THEME,
  parseQuotationTheme,
} from "@/shared/lib/quotation-theme";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function assertAdmin(ctx: Awaited<ReturnType<typeof requireAuthContext>>) {
  const canEdit =
    ctx.role.name === "ADMIN" ||
    ctx.tenantUser.isOrgOwner ||
    ctx.user.isSuperAdmin;
  if (!canEdit) {
    throw new ApiError(
      403,
      "Only workspace administrators can update the quotation logo."
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertAdmin(ctx);

    const { buffer } = await parseImageUploadFromRequest(request);
    // Use a timestamped path so previous quotations' branding snapshots keep
    // pointing to the exact logo they were originally generated with.
    const storageUrl = await uploadPublicImage(
      `${ctx.tenantId}/quotation-logo-${Date.now()}`,
      buffer
    );

    const tenant = await prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { quotationTheme: true },
    });
    const current = parseQuotationTheme(tenant?.quotationTheme) ?? DEFAULT_QUOTATION_THEME;
    const nextTheme = {
      ...current,
      logo: storageUrl,
      showCompanyLogo: true,
      updatedAt: new Date().toISOString(),
    };

    await prisma.tenant.update({
      where: { id: ctx.tenantId },
      data: {
        quotationTheme: nextTheme as unknown as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        logo: storageUrl,
        theme: nextTheme,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    assertAdmin(ctx);

    const tenant = await prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { quotationTheme: true },
    });
    const current = parseQuotationTheme(tenant?.quotationTheme) ?? DEFAULT_QUOTATION_THEME;
    const nextTheme = {
      ...current,
      logo: null,
      updatedAt: new Date().toISOString(),
    };

    await prisma.tenant.update({
      where: { id: ctx.tenantId },
      data: {
        quotationTheme: nextTheme as unknown as Prisma.InputJsonValue,
      },
    });

    return NextResponse.json({
      success: true,
      data: {
        logo: null,
        theme: nextTheme,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
