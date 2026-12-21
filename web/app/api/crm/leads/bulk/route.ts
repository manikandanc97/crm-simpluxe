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

    if (!body?.ids || !Array.isArray(body.ids)) {
      throw new ApiError(400, "Invalid request. Expected array of ids.");
    }

    const ids = body.ids;

    const count = await prisma.$transaction(async (tx) => {
      const updated = await tx.lead.updateMany({
        where: { id: { in: ids }, tenantId: ctx.tenantId },
        data: {
          deletedAt: new Date(),
          updatedById: ctx.user.id,
          lastActivityAt: new Date(),
        },
      });

      if (ids.length > 0) {
        await tx.timelineEvent.createMany({
          data: ids.map((leadId) => ({
            tenantId: ctx.tenantId,
            leadId,
            action: "Lead Deleted",
            description: "Lead was softly deleted (Bulk)",
            userId: ctx.user.id,
          })),
        });
      }

      return updated.count;
    });

    return NextResponse.json({
      success: true,
      data: { count },
    });
  } catch (error) {
    return handleApiError(error);
  }
}
