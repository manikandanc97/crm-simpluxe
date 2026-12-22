import { EventVisibility, Prisma, TaskPriority, TaskStatus } from "@prisma/client";
import { NextResponse, type NextRequest } from "next/server";
import { requireAuthContext } from "@/lib/server/auth-context";
import { queryTasksForTenant } from "@/lib/server/crm/tasks";
import { resolveAndValidateProjectLink } from "@/lib/server/crm/projects";
import { ApiError, handleApiError } from "@/lib/server/http";
import prisma from "@/lib/server/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
    const sp = request.nextUrl.searchParams;
    const rawPage = Number(sp.get("page") || 1);
    const rawLimit = Number(sp.get("limit") || 50);
    const tagsParam = sp.get("tags");

    const data = await queryTasksForTenant(ctx.tenantId, {
      page: Number.isFinite(rawPage) ? rawPage : 1,
      limit: Number.isFinite(rawLimit) ? rawLimit : 50,
      search: sp.get("search") || undefined,
      status: sp.get("status") || undefined,
      priority: sp.get("priority") || undefined,
      assignedToId: sp.get("assignedToId") || undefined,
      createdById: sp.get("createdById") || undefined,
      relatedLeadId: sp.get("relatedLeadId") || undefined,
      relatedCustomerId: sp.get("relatedCustomerId") || undefined,
      projectId: sp.get("projectId") || undefined,
      tags: tagsParam
        ? tagsParam
            .split(",")
            .map((t) => t.trim())
            .filter(Boolean)
        : undefined,
      startDate: sp.get("startDate") || undefined,
      endDate: sp.get("endDate") || undefined,
      sortBy: sp.get("sortBy") || undefined,
      sortOrder: sp.get("sortOrder") || undefined,
    });

    return NextResponse.json({
      success: true,
      data,
    });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: NextRequest) {
  try {
    const ctx = await requireAuthContext(request);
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

    if (!body.title || typeof body.title !== "string" || !body.title.trim()) {
      throw new ApiError(400, "Task title is required.");
    }

    const createdTask = await prisma.$transaction(async (tx) => {
      if (body.assignedToId) {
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

      const projectLink = await resolveAndValidateProjectLink(tx, ctx.tenantId, {
        projectId: body.projectId === undefined ? undefined : body.projectId || null,
        dealId: body.relatedDealId || null,
        customerId: body.relatedCustomerId || null,
        autoLinkFromDeal: true,
      });

      const task = await tx.task.create({
        data: {
          tenantId: ctx.tenantId,
          title: body.title!.trim(),
          description: body.description || null,
          dueDate: body.dueDate ? new Date(body.dueDate) : null,
          assignedToId: body.assignedToId || null,
          createdById: ctx.user.id,
          priority: body.priority || TaskPriority.MEDIUM,
          status: body.status || TaskStatus.PENDING,
          visibility: body.visibility || EventVisibility.PRIVATE,
          reminderDate: body.reminderDate ? new Date(body.reminderDate) : null,
          relatedLeadId: body.relatedLeadId || null,
          relatedCustomerId: body.relatedCustomerId || null,
          relatedMeetingId: body.relatedMeetingId || null,
          relatedQuotationId: body.relatedQuotationId || null,
          relatedDealId: projectLink.dealId,
          projectId: projectLink.projectId,
          tags: Array.isArray(body.tags) ? body.tags : [],
          checklist: body.checklist ?? [],
          attachments: body.attachments ?? [],
          completedAt: body.status === TaskStatus.COMPLETED ? new Date() : null,
        },
        include: {
          assignedTo: { select: { id: true, name: true, email: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          relatedLead: { select: { id: true, name: true, company: true } },
          relatedCustomer: { select: { id: true, name: true, company: true } },
          project: { select: { id: true, name: true, status: true } },
        },
      });

      await tx.timelineEvent.create({
        data: {
          tenantId: ctx.tenantId,
          taskId: task.id,
          leadId: task.relatedLeadId || null,
          projectId: task.projectId || null,
          dealId: task.relatedDealId || null,
          userId: ctx.user.id,
          action: "TASK_CREATED",
          description: `Task "${task.title}" created${task.assignedToId ? " and assigned" : ""}.`,
          metadata: {
            taskId: task.id,
            assignedToId: task.assignedToId,
            priority: task.priority,
            projectId: task.projectId,
            autoLinkedProject: projectLink.autoLinked,
          },
        },
      });

      if (task.assignedToId && task.assignedToId !== ctx.user.id) {
        await tx.notification.create({
          data: {
            tenantId: ctx.tenantId,
            userId: task.assignedToId,
            title: "Task Assigned",
            message: `You have been assigned to task "${task.title}".`,
            type: "TASK_ASSIGNED",
          },
        });
      }

      return task;
    });

    return NextResponse.json({
      success: true,
      data: createdTask,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
