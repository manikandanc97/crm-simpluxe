import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { decryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";
import { parseImageUploadFromRequest, uploadPublicImage } from "@/lib/server/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_PRIMARY_COLOR = "#10b981";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);

    const canEdit =
      ctx.role.name === "ADMIN" || ctx.tenantUser.isOrgOwner || ctx.user.isSuperAdmin;
    if (!canEdit) {
      throw new ApiError(403, "Only workspace administrators can update the workspace logo.");
    }

    const { buffer } = await parseImageUploadFromRequest(request);
    const storageUrl = await uploadPublicImage(`${ctx.tenantId}/logo`, buffer);

    const updated = await prisma.tenant.update({
      where: { id: ctx.tenantId },
      data: {
        logo: storageUrl,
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

    const brandPrimaryColor = updated.brandPrimaryColor || DEFAULT_PRIMARY_COLOR;

    return NextResponse.json({
      success: true,
      data: {
        success: true,
        logo: updated.logo,
        brandPrimaryColor,
        workspace: {
          name: updated.name || "Simpluxe CRM Workspace",
          taxId: decryptField(updated.taxId) || "",
          address: decryptField(updated.address) || "",
          currency: updated.currency || "INR",
          timezone: updated.timezone || "ist",
          logo: updated.logo || null,
          brandPrimaryColor,
          plan: updated.plan || "free",
        },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
