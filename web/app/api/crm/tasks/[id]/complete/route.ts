import { TaskStatus } from "@prisma/client";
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
    const body = (await request.json().catch(() => ({}))) as { note?: string };

    const updatedTask = await prisma.$transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: { id, tenantId: ctx.tenantId },
      });
      if (!task) {
        throw new ApiError(404, "Task not found.");
      }
      if (task.status === TaskStatus.COMPLETED) {
        throw new ApiError(400, "Task is already completed.");
      }

      const updated = await tx.task.update({
        where: { id, tenantId: ctx.tenantId },
        data: {
          status: TaskStatus.COMPLETED,
          progress: 100,
          completedAt: new Date(),
          completedById: ctx.user.id,
        },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          taskId: id,
          userId: ctx.user.id,
          action: "TASK_COMPLETED",
          description: body.note || "Task was marked as completed",
          metadata: { note: body.note ?? null },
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
