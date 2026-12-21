import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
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
      progress?: number;
    };

    const progress = Number(body.progress);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) {
      throw new ApiError(400, "Progress must be a number between 0 and 100.");
    }

    const updatedTask = await prisma.$transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: { id, tenantId: ctx.tenantId },
      });
      if (!task) {
        throw new ApiError(404, "Task not found.");
      }

      const updated = await tx.task.update({
        where: { id, tenantId: ctx.tenantId },
        data: { progress: Math.round(progress) },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          taskId: id,
          userId: ctx.user.id,
          action: "PROGRESS_UPDATED",
          description: `Updated progress to ${Math.round(progress)}%`,
          metadata: {
            previousProgress: task.progress,
            newProgress: Math.round(progress),
          },
        },
      });

      return updated;
    });

    return NextResponse.json({
      success: true,
      data: updatedTask,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
