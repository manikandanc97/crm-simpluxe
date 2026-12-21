import { CustomerStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const body = (await request.json().catch(() => ({}))) as { ids?: string[] };

    if (!Array.isArray(body.ids)) {
      throw new ApiError(400, "Invalid request. Expected array of ids.");
    }

    const result = await prisma.customer.updateMany({
      where: { id: { in: body.ids }, tenantId: ctx.tenantId },
      data: { deletedAt: new Date(), status: CustomerStatus.INACTIVE },
    });

    return NextResponse.json({
      success: true,
      data: { count: result.count },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
