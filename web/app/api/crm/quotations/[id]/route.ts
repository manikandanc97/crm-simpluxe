import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { quotationScope, readQuotationInput } from "@/lib/server/crm/quotations";
import {
  getQuotationDetailForTenant,
  updateQuotationForTenant,
} from "@/lib/server/crm/quotations/detail-service";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ id: string }> };

export async function GET(request: NextRequest, { params }: RouteContext) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await params;
    const data = await getQuotationDetailForTenant(ctx, id);
    return NextResponse.json(
      { success: true, data },
      {
        headers: {
          "Cache-Control": "private, no-store, no-cache, must-revalidate",
          "X-Content-Type-Options": "nosniff",
        },
      }
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: NextRequest, { params }: RouteContext) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await params;
    const body = await readQuotationInput(request);
    const data = await updateQuotationForTenant(ctx, id, body);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(request: NextRequest, { params }: RouteContext) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await params;
    const result = await prisma.quotation.updateMany({
      where: { id, ...quotationScope(ctx, "delete") },
      data: { deletedAt: new Date() },
    });
    if (!result.count) throw new ApiError(404, "Quotation not found.");
    return NextResponse.json({ success: true, data: { id } });
  } catch (error) {
    return handleApiError(error);
  }
}
