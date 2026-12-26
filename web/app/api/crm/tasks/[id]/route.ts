import { EventVisibility, Prisma, TaskPriority, TaskStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { formatRelativeDate } from "@/lib/server/crm/formatters";
import { resolveAndValidateProjectLink } from "@/lib/server/crm/projects";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    const task = await prisma.task.findFirst({
      where: { id, tenantId: ctx.tenantId, deletedAt: null },
      include: {
        assignedTo: { select: { id: true, name: true, email: true } },
        relatedLead: {
          select: { id: true, name: true, company: true, email: true },
        },
        relatedCustomer: {
          select: { id: true, name: true, company: true, email: true },
        },
        relatedMeeting: { select: { id: true, title: true } },
        relatedQuotation: {
          select: { id: true, quoteNumber: true, client: true, amount: true },
        },
        timelineEvents: {
          include: {
            user: { select: { id: true, name: true, email: true } },
          },
          orderBy: { createdAt: "desc" },
        },
        attachmentsList: true,
      },
    });

    if (!task) {
      throw new ApiError(404, "Task not found.");
    }

    const checklistArray = Array.isArray(task.checklist)
      ? (task.checklist as Array<{ completed?: boolean }>)
      : [];
    const totalChecklist = checklistArray.length;
    const completedChecklist = checklistArray.filter((c) =>
      Boolean(c.completed)
    ).length;
    const now = new Date();
    const isTaskOverdue = Boolean(
      task.dueDate &&
        task.dueDate < now &&
        task.status !== TaskStatus.COMPLETED &&
        task.status !== TaskStatus.CANCELLED
    );

    return NextResponse.json({
      success: true,
      data: {
        ...task,
        description: task.description || "",
        dueDateValue: task.dueDate ? task.dueDate.toISOString() : null,
        dueDate: formatRelativeDate(task.dueDate, { fallback: "No due date" }),
        reminderDate: task.reminderDate
          ? task.reminderDate.toISOString()
          : null,
        completedAt: task.completedAt ? task.completedAt.toISOString() : null,
        checklist: checklistArray,
        attachments: Array.isArray(task.attachments) ? task.attachments : [],
        isOverdue: isTaskOverdue,
        progress:
          task.progress > 0
            ? task.progress
            : totalChecklist > 0
              ? Math.round((completedChecklist / totalChecklist) * 100)
              : task.status === TaskStatus.COMPLETED
                ? 100
                : 0,
        subtaskCount: { total: totalChecklist, completed: completedChecklist },
      },
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as {
      title?: string;
      description?: string | null;
      dueDate?: string | null;
      assignedToId?: string | null;
      priority?: TaskPriority;
      status?: TaskStatus;
      visibility?: EventVisibility;
      reminderDate?: string | null;
      relatedLeadId?: string | null;
      relatedCustomerId?: string | null;
      relatedMeetingId?: string | null;
      relatedQuotationId?: string | null;
      relatedDealId?: string | null;
      projectId?: string | null;
      tags?: string[];
      checklist?: Prisma.InputJsonValue;
      attachments?: Prisma.InputJsonValue;
    };

    const updatedTask = await prisma.$transaction(async (tx) => {
      const existing = await tx.task.findFirst({
        where: { id, tenantId: ctx.tenantId },
      });
      if (!existing || existing.deletedAt) {
        throw new ApiError(404, "Task not found.");
      }

      if (body.assignedToId && body.assignedToId !== existing.assignedToId) {
        const isValidAssignee = await tx.tenantUser.findFirst({
          where: {
            userId: body.assignedToId,
            tenantId: ctx.tenantId,
            status: "ACTIVE",
          },
          select: { id: true },
        });
        if (!isValidAssignee) {
          throw new ApiError(
            400,
            "Invalid assignment: User does not belong to this workspace or is inactive."
          );
        }
      }

      const targetStatus = body.status || existing.status;
      const isCompleting =
        targetStatus === TaskStatus.COMPLETED &&
        existing.status !== TaskStatus.COMPLETED;
      const isReopening =
        targetStatus !== TaskStatus.COMPLETED &&
        existing.status === TaskStatus.COMPLETED;

      let completedAtValue = existing.completedAt;
      if (isCompleting) completedAtValue = new Date();
      else if (isReopening) completedAtValue = null;

      const nextProjectInput =
        body.projectId !== undefined
          ? body.projectId || null
          : existing.projectId;
      const nextDealId =
        body.relatedDealId !== undefined
          ? body.relatedDealId || null
          : existing.relatedDealId;
      const nextCustomerId =
        body.relatedCustomerId !== undefined
          ? body.relatedCustomerId || null
          : existing.relatedCustomerId;

      const shouldResolveProjectLink =
        body.projectId !== undefined ||
        body.relatedDealId !== undefined ||
        body.relatedCustomerId !== undefined;

      const projectLink = shouldResolveProjectLink
        ? await resolveAndValidateProjectLink(tx, ctx.tenantId, {
            projectId:
              body.projectId === undefined
                ? existing.projectId === null && body.relatedDealId !== undefined
                  ? undefined
                  : nextProjectInput
                : nextProjectInput,
            dealId: nextDealId,
            customerId: nextCustomerId,
            autoLinkFromDeal:
              body.projectId === undefined && body.relatedDealId !== undefined,
          })
        : {
            projectId: existing.projectId,
            dealId: existing.relatedDealId,
            autoLinked: false,
          };

      const updated = await tx.task.update({
        where: { id, tenantId: ctx.tenantId },
        data: {
          ...(body.title !== undefined ? { title: body.title } : {}),
          ...(body.description !== undefined
            ? { description: body.description }
            : {}),
          ...(body.dueDate !== undefined
            ? { dueDate: body.dueDate ? new Date(body.dueDate) : null }
            : {}),
          ...(body.assignedToId !== undefined
            ? { assignedToId: body.assignedToId }
            : {}),
          ...(body.priority !== undefined ? { priority: body.priority } : {}),
          status: targetStatus,
          ...(body.visibility !== undefined
            ? { visibility: body.visibility }
            : {}),
          ...(body.reminderDate !== undefined
            ? {
                reminderDate: body.reminderDate
                  ? new Date(body.reminderDate)
                  : null,
              }
            : {}),
          ...(body.relatedLeadId !== undefined
            ? { relatedLeadId: body.relatedLeadId }
            : {}),
          ...(body.relatedCustomerId !== undefined
            ? { relatedCustomerId: body.relatedCustomerId }
            : {}),
          ...(body.relatedMeetingId !== undefined
            ? { relatedMeetingId: body.relatedMeetingId }
            : {}),
          ...(body.relatedQuotationId !== undefined
            ? { relatedQuotationId: body.relatedQuotationId }
            : {}),
          ...(body.relatedDealId !== undefined || projectLink.dealId !== existing.relatedDealId
            ? { relatedDealId: projectLink.dealId }
            : {}),
          ...(body.projectId !== undefined || projectLink.projectId !== existing.projectId
            ? { projectId: projectLink.projectId }
            : {}),
          ...(body.tags !== undefined ? { tags: body.tags } : {}),
          ...(body.checklist !== undefined
            ? { checklist: body.checklist }
            : {}),
          ...(body.attachments !== undefined
            ? { attachments: body.attachments }
            : {}),
          completedAt: completedAtValue,
        },
        include: {
          assignedTo: { select: { id: true, name: true, email: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          relatedLead: { select: { id: true, name: true, company: true } },
          relatedCustomer: { select: { id: true, name: true, company: true } },
        },
      });

      if (
        body.assignedToId !== undefined &&
        body.assignedToId !== existing.assignedToId
      ) {
        const action =
          body.assignedToId === null
            ? "TASK_UNASSIGNED"
            : existing.assignedToId
              ? "TASK_REASSIGNED"
              : "TASK_ASSIGNED";

        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            taskId: updated.id,
            userId: ctx.user.id,
            action,
            description: `Task assignment updated.`,
            metadata: {
              taskId: updated.id,
              previousAssigneeId: existing.assignedToId,
              assignedToId: body.assignedToId,
            },
          },
        });
      }

      if (existing.relatedLeadId) {
        const leadAction = isCompleting
          ? "Task Completed"
          : isReopening
            ? "Task Reopened"
            : "Task Updated";
        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            leadId: existing.relatedLeadId,
            taskId: id,
            userId: ctx.user.id,
            action: leadAction,
            description: `Task "${existing.title}" was ${isCompleting ? "marked as completed" : isReopening ? "reopened" : "updated"}.`,
          },
        });
      }

      if (
        body.assignedToId &&
        body.assignedToId !== existing.assignedToId &&
        body.assignedToId !== ctx.user.id
      ) {
        await tx.notification.create({
          data: {
            tenantId: ctx.tenantId,
            userId: body.assignedToId,
            title: "Task Reassigned",
            message: `Task "${updated.title}" has been reassigned to you.`,
            type: "TASK_ASSIGNED",
          },
        });
      }

      if (
        targetStatus !== existing.status &&
        updated.createdById &&
        updated.createdById !== ctx.user.id
      ) {
        await tx.notification.create({
          data: {
            tenantId: ctx.tenantId,
            userId: updated.createdById,
            title: `Task ${targetStatus}`,
            message: `Task "${updated.title}" status changed to ${targetStatus}.`,
            type: "TASK_UPDATED",
          },
        });
      }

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

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const ctx = await requireAuthContext(request);
    const { id } = await context.params;

    const deletedTask = await prisma.$transaction(async (tx) => {
      const task = await tx.task.findFirst({
        where: { id, tenantId: ctx.tenantId },
      });
      if (!task) {
        throw new ApiError(404, "Task not found.");
      }

      const deleted = await tx.task.update({
        where: { id, tenantId: ctx.tenantId },
        data: { deletedAt: new Date() },
      });

      if (deleted.relatedLeadId) {
        await tx.timelineEvent.create({
          data: {
            tenantId: ctx.tenantId,
            leadId: deleted.relatedLeadId,
            userId: ctx.user.id,
            action: "Task Deleted",
            description: `Task "${deleted.title}" was deleted.`,
          },
        });
      }

      return deleted;
    });

    return NextResponse.json({
      success: true,
      data: deletedTask,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export { PUT as PATCH };
