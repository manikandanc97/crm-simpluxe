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

    const updatedTask = await prisma.$transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: { id, tenantId: ctx.tenantId },
      });
      if (!task) {
        throw new ApiError(404, "Task not found.");
      }
      if (task.status !== TaskStatus.BLOCKED) {
        throw new ApiError(400, "Task is not blocked.");
      }

      const updated = await tx.task.update({
        where: { id, tenantId: ctx.tenantId },
        data: { status: TaskStatus.IN_PROGRESS },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          taskId: id,
          userId: ctx.user.id,
          action: "BLOCKER_RESOLVED",
          description: "Blocker was resolved",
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
