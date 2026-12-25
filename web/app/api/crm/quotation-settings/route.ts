import { Prisma } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { decryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import {
  DEFAULT_QUOTATION_THEME,
  parseQuotationTheme,
  quotationThemeSchema,
} from "@/shared/lib/quotation-theme";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function canEditQuotationTheme(ctx: Awaited<ReturnType<typeof requireAuthContext>>) {
  return (
    ctx.role.name === "ADMIN" ||
    ctx.tenantUser.isOrgOwner ||
    ctx.user.isSuperAdmin
  );
}

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const tenant = await prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: {
        name: true,
        logo: true,
        address: true,
        taxId: true,
        brandPrimaryColor: true,
        quotationTheme: true,
      },
    });

    const saved = parseQuotationTheme(tenant?.quotationTheme);
    const isSimpluxe =
      ctx.tenantUser.tenant.slug === (process.env.SIMPLUXE_BRAND_TENANT_SLUG || "simpluxe");
    const defaultAccent =
      (isSimpluxe ? process.env.SIMPLUXE_QUOTATION_ACCENT : null) ||
      tenant?.brandPrimaryColor ||
      DEFAULT_QUOTATION_THEME.accentColor;

    const theme = saved ?? {
      ...DEFAULT_QUOTATION_THEME,
      accentColor: /^#[0-9a-f]{6}$/i.test(defaultAccent)
        ? defaultAccent.toLowerCase()
        : DEFAULT_QUOTATION_THEME.accentColor,
      logo: null,
    };

    const branding = {
      name: tenant?.name || "Workspace",
      logo: theme.logo ?? tenant?.logo ?? null,
      accent: theme.accentColor,
      website: isSimpluxe ? "simpluxe.in" : undefined,
      email: isSimpluxe ? "connect@simpluxe.in" : undefined,
      phone: isSimpluxe ? (process.env.SIMPLUXE_BUSINESS_PHONE || "+91 86757 48207") : undefined,
      address: decryptField(tenant?.address ?? null) || undefined,
      gstin: decryptField(tenant?.taxId ?? null) || undefined,
      filenamePrefix: isSimpluxe ? "Simpluxe-" : "",
      template: theme.template,
      showQuoteNumber: theme.showQuoteNumber,
      showCompanyLogo: theme.showCompanyLogo,
      showCompanyAddress: theme.showCompanyAddress,
      showGSTIN: theme.showGSTIN,
      showAuthorizedSignatory: theme.showAuthorizedSignatory,
      showPageNumber: theme.showPageNumber,
      showGeneratedDate: theme.showGeneratedDate,
      showQrCode: theme.showQrCode,
    };

    return NextResponse.json(
      {
        success: true,
        data: {
          theme,
          hasCustomTheme: Boolean(saved),
          workspaceName: tenant?.name || "Workspace",
          workspaceLogo: tenant?.logo || null,
          branding,
          canEdit: canEditQuotationTheme(ctx),
        },
      },
      { headers: { "Cache-Control": "private, no-store" } }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    if (!canEditQuotationTheme(ctx)) {
      throw new ApiError(
        403,
        "Only workspace administrators can customize the quotation theme."
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = quotationThemeSchema.safeParse(body);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      throw new ApiError(400, `${issue.path.join(".") || "theme"}: ${issue.message}`);
    }

    const nextTheme = {
      ...parsed.data,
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
        theme: nextTheme,
        hasCustomTheme: true,
        canEdit: true,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
