import { QuotationStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { decryptField } from "@/lib/server/encryption";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      status?: QuotationStatus;
    };

    if (!body.status) {
      throw new ApiError(400, "status is required.");
    }

    const existing = await prisma.quotation.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      select: { id: true },
    });
    if (!existing) {
      throw new ApiError(404, "Quotation not found.");
    }

    const updated = await prisma.quotation.update({
      where: { id },
      data: { status: body.status },
    });

    return NextResponse.json({
      success: true,
      data: {
        ...updated,
        client: decryptField(updated.client) || "",
        notes: decryptField(updated.notes) || "",
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
