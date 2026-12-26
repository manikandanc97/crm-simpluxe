import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const tenant = await prisma.tenant.findUnique({
      where: { id: ctx.tenantId },
      select: { mfaPolicy: true },
    });

    return NextResponse.json({
      success: true,
      data: {
        mfaPolicy: tenant?.mfaPolicy ?? "OPTIONAL",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    if (ctx.isDemo) {
      throw new ApiError(403, "MFA policy cannot be modified in the demo workspace.");
    }
    const canEdit =
      ctx.role.name === "ADMIN" || ctx.tenantUser.isOrgOwner || ctx.user.isSuperAdmin;
    if (!canEdit) {
      throw new ApiError(403, "Only workspace administrators can update MFA policy.");
    }

    const body = (await request.json().catch(() => ({}))) as {
      mfaPolicy?: "OPTIONAL" | "REQUIRED";
    };
    const policy = body?.mfaPolicy;

    if (!policy || !["OPTIONAL", "REQUIRED"].includes(policy)) {
      throw new ApiError(400, 'Valid mfaPolicy ("OPTIONAL" or "REQUIRED") is required');
    }

    const updated = await prisma.tenant.update({
      where: { id: ctx.tenantId },
      data: { mfaPolicy: policy },
      select: { mfaPolicy: true },
    });

    return NextResponse.json({
      success: true,
      data: {
        success: true,
        mfaPolicy: updated.mfaPolicy,
        message: `Organization MFA policy updated to ${policy}`,
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
