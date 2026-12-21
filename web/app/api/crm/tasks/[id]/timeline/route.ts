import { Prisma, TaskStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
      description?: string;
      metadata?: Record<string, unknown>;
    };

    if (!body.action || !body.action.trim()) {
      throw new ApiError(400, "Timeline event action is required.");
    }

    const event = await prisma.$transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: { id, tenantId: ctx.tenantId },
        select: { id: true },
      });
      if (!task) {
        throw new ApiError(404, "Task not found.");
      }

      const created = await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          taskId: id,
          userId: ctx.user.id,
          action: body.action!.trim(),
          description: body.description || "",
          metadata: (body.metadata || {}) as Prisma.InputJsonValue,
        },
      });

      if (body.action === "BLOCKER_REPORTED") {
        await tx.task.update({
          where: { id, tenantId: ctx.tenantId },
          data: { status: TaskStatus.BLOCKED },
        });
      }

      return created;
    });

    return NextResponse.json({
      success: true,
      data: event,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
