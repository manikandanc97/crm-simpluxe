import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    if (!id) {
      throw new ApiError(400, "Event ID is required.");
    }

    const existing = await prisma.meeting.findFirst({
      where: {
        id,
        tenantId: ctx.tenantId,
      },
      select: { id: true },
    });

    if (!existing) {
      throw new ApiError(404, "Event not found.");
    }

    await prisma.meeting.delete({
      where: { id: existing.id },
    });

    return NextResponse.json({
      success: true,
      data: { id: existing.id },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
